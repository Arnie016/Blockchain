from faster_whisper import WhisperModel
from script import LINES
import soundfile as sf
from scipy.signal import resample_poly
m=WhisperModel('base.en',device='cpu',compute_type='int8',cpu_threads=4)
for i,t,g,_ in LINES:
    s,_i=m.transcribe(resample_poly(sf.read(f'tts/{i}.wav',dtype='float32')[0],2,3).astype('float32'),beam_size=3); h=' '.join(x.text.strip() for x in s); print(i,'|',h)
