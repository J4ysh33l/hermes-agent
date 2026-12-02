#!/usr/bin/env bash
# Sound design (all synthesised with ffmpeg, no outside assets) + mix to -14 LUFS / -1 dBTP.
# usage: mix.sh <silent.mp4> <out.mp4>   (event times are video seconds; the voice starts 0.4 s in)
set -euo pipefail
cd "$(dirname "$0")"
V=$1 OUT=$2 D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V")
S=audio/sfx; R=48000; mkdir -p $S
ff() { ffmpeg -v error -y "$@"; }
# drone: detuned low fifths, slow pulse, cuts dead at the last word ("me", 29.52 s)
ff -f lavfi -i "aevalsrc='0.30*sin(2*PI*55*t)*(0.65+0.35*sin(2*PI*0.23*t))+0.22*sin(2*PI*82.41*t+0.4*sin(2*PI*0.11*t))+0.10*sin(2*PI*110.6*t)*(0.5+0.5*sin(2*PI*0.5*t))+0.05*sin(2*PI*164.8*t)|0.30*sin(2*PI*55.3*t)*(0.65+0.35*sin(2*PI*0.21*t))+0.22*sin(2*PI*82.2*t)+0.10*sin(2*PI*110*t)*(0.5+0.5*cos(2*PI*0.5*t))+0.05*sin(2*PI*165.2*t):s=$R:d=29.52'" \
  -af "lowpass=f=700,afade=t=in:d=1.2,volume='if(gt(t,24.1),1.6,1)':eval=frame" $S/drone.wav
ff -f lavfi -i "anoisesrc=d=1.1:c=pink:r=$R:a=0.6" -af "highpass=f=300,lowpass=f=5000,afade=t=in:d=0.85:curve=exp,afade=t=out:st=0.85:d=0.25" -ac 2 $S/whoosh.wav
ff -f lavfi -i "sine=f=46:d=2.2:r=$R" -f lavfi -i "anoisesrc=d=0.25:c=brown:r=$R:a=0.9" -filter_complex "[0]volume=1.0,afade=t=out:st=0.05:d=2.1:curve=exp[a];[1]lowpass=f=180,afade=t=out:d=0.25[b];[a][b]amix=2:normalize=0" -ac 2 $S/boom.wav
ff -f lavfi -i "sine=f=58:d=0.22:r=$R" -af "afade=t=in:d=0.01,afade=t=out:st=0.03:d=0.19:curve=exp,volume=1.6" -ac 2 $S/thump.wav
ff -f lavfi -i "sine=f=38:d=3:r=$R" -f lavfi -i "anoisesrc=d=0.5:c=white:r=$R:a=0.5" -filter_complex "[0]afade=t=out:st=0.05:d=2.9:curve=exp,volume=1.3[a];[1]highpass=f=2000,afade=t=out:d=0.5:curve=exp,volume=0.5[b];[a][b]amix=2:normalize=0" -ac 2 $S/hit.wav
# events: name@seconds@gain
EV="whoosh@4.4@0.55 whoosh@6.3@0.6 boom@7.76@0.9 boom@23.2@0.75 thump@26.7@0.9 thump@26.98@0.7 thump@27.6@0.9 thump@27.88@0.7 thump@28.45@1.0 thump@28.73@0.8 hit@28.98@1.0 boom@29.52@1.0"
in=(-i audio/vo.wav -i $S/drone.wav) fc="[1]adelay=400|400,aresample=$R,volume=1.0[vo];[2]volume=0.32[dr];" mixin="[vo][dr]" n=3 k=0
for e in $EV; do IFS=@ read name t g <<<"$e"; in+=(-i $S/$name.wav); ms=$(python3 -c "print(int($t*1000))")
  fc+="[$n]adelay=$ms|$ms,volume=$g[e$k];"; mixin+="[e$k]"; n=$((n+1)); k=$((k+1)); done
fc+="${mixin}amix=inputs=$((n-1)):normalize=0:duration=longest,apad,atrim=0:$D,loudnorm=I=-14:TP=-1:LRA=11,aresample=$R[a]"
ff -i "$V" "${in[@]}" -filter_complex "$fc" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -ar $R "$OUT"
echo "mixed $OUT"
