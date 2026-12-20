import io
import sys

import av
import numpy as np
from faster_whisper import WhisperModel


def read_audio(recording):
    sample_rate = 16000
    resampler = av.AudioResampler(format='fltp', layout='mono', rate=sample_rate)
    chunks = []
    count = 0
    with av.open(io.BytesIO(recording)) as container:
        for frame in container.decode(audio=0):
            for packet in resampler.resample(frame):
                data = packet.to_ndarray()[0]
                count += data.size
                if count > sample_rate * 46:
                    raise ValueError('Recording is too long')
                chunks.append(data)
    return np.concatenate(chunks) if chunks else np.empty(0, dtype=np.float32)


if __name__ == '__main__':
    try:
        audio = read_audio(sys.stdin.buffer.read(5 * 1024 * 1024 + 1))
    except (av.FFmpegError, IndexError, ValueError):
        sys.exit(2)
    if not audio.size:
        sys.exit(0)
    model = WhisperModel(sys.argv[1], device='cpu', compute_type='int8', cpu_threads=2, local_files_only=True)
    segments, _ = model.transcribe(audio, beam_size=3, vad_filter=True)
    transcript = ' '.join(segment.text.strip() for segment in segments).strip()
    sys.stdout.buffer.write(transcript.encode('utf-8'))
