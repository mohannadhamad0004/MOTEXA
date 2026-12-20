import {useEffect, useRef, useState} from 'react';
import {Platform} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {File} from 'expo-file-system';
import {IntelligenceAction} from './IntelligenceVisuals';
import type {ChatDocument} from './intelligence-api';
import {useMechanicTheme} from './MechanicUI';

const documentTypes = ['application/pdf', 'text/plain'];
const sizeLimit = 5 * 1024 * 1024;

async function pickDocument() {
  if (Platform.OS === 'android') {
    const picked = await File.pickFileAsync({mimeTypes: documentTypes, multipleFiles: false});
    if (picked.canceled) return null;
    const file = picked.result;
    return {name: file.name, size: file.size, read: () => file.base64()};
  }
  const picked = await DocumentPicker.getDocumentAsync({type: documentTypes, copyToCacheDirectory: true});
  if (picked.canceled) return null;
  const asset = picked.assets[0];
  return {name: asset.name, size: asset.size, read: async () => {
    if (Platform.OS !== 'web') return new File(asset.uri).base64();
    const blob = asset.file ?? await (await fetch(asset.uri)).blob();
    if (blob.size > sizeLimit) throw new Error('size');
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.readAsDataURL(blob);
    });
  }};
}

export default function IntelligenceDocumentPicker({disabled, onDocument, onError}: {
  disabled: boolean;
  onDocument: (document: ChatDocument) => void;
  onError: (message: string) => void;
}) {
  const {t} = useMechanicTheme();
  const [reading, setReading] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), [disabled]);

  async function importDocument() {
    if (disabled || active.current) return;
    const request = new AbortController();
    active.current = request;
    setReading(true);
    onError('');
    try {
      const document = await pickDocument();
      if (!document || request.signal.aborted) return;
      const name = document.name.toLowerCase();
      const type = name.endsWith('.pdf') ? 'pdf' : name.endsWith('.txt') ? 'txt' : null;
      if (!type) throw new Error('type');
      if (document.size && document.size > sizeLimit) throw new Error('size');
      const base64 = await document.read();
      if (!base64 || base64.length > Math.ceil(sizeLimit / 3) * 4) throw new Error('size');
      if (!request.signal.aborted) onDocument({type, base64, name: document.name.slice(0, 160)});
    } catch (error) {
      if (request.signal.aborted) return;
      const code = error instanceof Error ? error.message : '';
      onError(code === 'type' || code === 'size'
        ? t('Choose a PDF or TXT file up to 5 MB.', 'اختر ملف PDF أو TXT بحجم لا يتجاوز 5 ميغابايت.')
        : t('Could not read the document. Try again.', 'تعذّرت قراءة المستند. حاول مرة أخرى.'));
    } finally {
      active.current = null;
      setReading(false);
    }
  }

  return <IntelligenceAction iconOnly quiet icon={reading ? 'hourglass-outline' : 'attach-outline'}
    testID="intelligence-attach-document" disabled={disabled || reading}
    label={reading ? t('Reading document', 'جارٍ قراءة المستند') : t('Attach PDF or TXT', 'إرفاق PDF أو TXT')}
    onPress={() => void importDocument()}/>;
}
