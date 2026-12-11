import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";

export async function pickProviderDocument(kind: string) {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["image/jpeg", "image/png", "application/pdf"],
    // Read the Android user's selected content URI immediately. Expo Go's scoped file
    // system can reject the copy that DocumentPicker puts in its Android cache.
    copyToCacheDirectory: Platform.OS !== "android",
    multiple: false,
  });
  if (result.canceled) return null;
  const a = result.assets[0];
  if (a.size && a.size > 5 * 1024 * 1024) throw Error("Choose a document under 5 MB.");
  let base64: string;
  if (Platform.OS === "web") {
    const blob = a.file ?? (await (await fetch(a.uri)).blob());
    base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(Error("Document could not be read."));
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.readAsDataURL(blob);
    });
  } else base64 = await new File(a.uri).base64();
  return { kind, fileName: a.name, mimeType: a.mimeType, base64 };
}
