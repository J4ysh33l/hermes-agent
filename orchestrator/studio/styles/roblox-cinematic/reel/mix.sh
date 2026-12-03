#!/usr/bin/env bash
# Sound design (all synthesised with ffmpeg, no outside assets) + mix to -14 LUFS / -1 dBTP.
# usage: mix.sh <silent.mp4> <out.mp4>   (event times are video seconds; the voice starts 0.4 s in)
set -euo pipefail
cd "$(dirname "$0")"
V=$1 OUT=$2 D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V")
S=audio/sfx; R=48000
mkdir -p "$S"   # gitignored: made here, never by hand
ff() { ffmpeg -v error -y "$@"; }
# event times come from the narration's word times (audio/words.json; video time = word time + 0.4 s):
# name@word-index@offset-seconds@gain. Word indices are for "The Eye" script.
EVW="whoosh@11@-0.02@0.55 whoosh@17@-0.9@0.6 boom@19@0@0.9 boom@64@0@0.75 thump@77@-1.32@0.9 thump@77@-1.04@0.7 thump@77@-0.42@0.9 thump@77@-0.14@0.7 thump@77@0.43@1.0 thump@77@0.71@0.8 hit@81@0@1.0 boom@83@0@1.0"
read END SWELL EV < <(python3 - "$EVW" <<'P'
import json, sys
w = json.load(open("audio/words.json")); at = lambda i: w[i]["t"] + 0.4
ev = " ".join(f"{n}@{at(int(i)) + float(o):.2f}@{g}" for n, i, o, g in (e.split("@") for e in sys.argv[1].split()))
print(f"{at(len(w) - 1):.2f} {at(68):.2f} {ev}")
P
)
# drone: detuned low fifths, slow pulse, cuts dead at the last word
ff -f lavfi -i "aevalsrc='0.30*sin(2*PI*55*t)*(0.65+0.35*sin(2*PI*0.23*t))+0.22*sin(2*PI*82.41*t+0.4*sin(2*PI*0.11*t))+0.10*sin(2*PI*110.6*t)*(0.5+0.5*sin(2*PI*0.5*t))+0.05*sin(2*PI*164.8*t)|0.30*sin(2*PI*55.3*t)*(0.65+0.35*sin(2*PI*0.21*t))+0.22*sin(2*PI*82.2*t)+0.10*sin(2*PI*110*t)*(0.5+0.5*cos(2*PI*0.5*t))+0.05*sin(2*PI*165.2*t):s=$R:d=$END'" \
  -af "lowpass=f=700,afade=t=in:d=1.2,volume='if(gt(t,$SWELL),1.6,1)':eval=frame" $S/drone.wav
ff -f lavfi -i "anoisesrc=d=1.1:c=pink:r=$R:a=0.6" -af "highpass=f=300,lowpass=f=5000,afade=t=in:d=0.85:curve=exp,afade=t=out:st=0.85:d=0.25" -ac 2 $S/whoosh.wav
ff -f lavfi -i "sine=f=46:d=2.2:r=$R" -f lavfi -i "anoisesrc=d=0.25:c=brown:r=$R:a=0.9" -filter_complex "[0]volume=1.0,afade=t=out:st=0.05:d=2.1:curve=exp[a];[1]lowpass=f=180,afade=t=out:d=0.25[b];[a][b]amix=2:normalize=0" -ac 2 $S/boom.wav
ff -f lavfi -i "sine=f=58:d=0.22:r=$R" -af "afade=t=in:d=0.01,afade=t=out:st=0.03:d=0.19:curve=exp,volume=1.6" -ac 2 $S/thump.wav
ff -f lavfi -i "sine=f=38:d=3:r=$R" -f lavfi -i "anoisesrc=d=0.5:c=white:r=$R:a=0.5" -filter_complex "[0]afade=t=out:st=0.05:d=2.9:curve=exp,volume=1.3[a];[1]highpass=f=2000,afade=t=out:d=0.5:curve=exp,volume=0.5[b];[a][b]amix=2:normalize=0" -ac 2 $S/hit.wav
in=(-i audio/vo.wav -i $S/drone.wav) fc="[1]adelay=400|400,aresample=$R,volume=1.0[vo];[2]volume=0.32[dr];" mixin="[vo][dr]" n=3 k=0
for e in $EV; do IFS=@ read name t g <<<"$e"; in+=(-i $S/$name.wav); ms=$(python3 -c "print(int($t*1000))")
  fc+="[$n]adelay=$ms|$ms,volume=$g[e$k];"; mixin+="[e$k]"; n=$((n+1)); k=$((k+1)); done
fc+="${mixin}amix=inputs=$((n-1)):normalize=0:duration=longest,apad,atrim=0:$D,loudnorm=I=-14:TP=-1:LRA=11,aresample=$R[a]"
ff -i "$V" "${in[@]}" -filter_complex "$fc" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -ar $R "$OUT"
echo "mixed $OUT"
