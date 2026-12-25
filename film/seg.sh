#!/bin/bash
# seg.sh index : renders one 96-frame piece (5 warm-up frames are thrown away so the denoiser's memory is settled)
set -o pipefail; cd "$(dirname "$0")"; N=8082; L=96; i=$1; a=$((10#$i*L)); b=$((a+L)); [ $b -gt $N ] && b=$N; w=$((a<5?a:5)); o=seg/$(printf %03d $((10#$i))).mp4; [ -f $o ] && exit 0
./film_run 1920 1080 $((a-w)) $b | ffmpeg -loglevel error -y -f rawvideo -pix_fmt rgb24 -s 1920x1080 -r 24 -i - -vf "trim=start_frame=$w,setpts=PTS-STARTPTS" -c:v libx264 -preset ultrafast -crf 9 -pix_fmt yuv420p -threads 1 seg/tmp$i.mp4 && mv seg/tmp$i.mp4 $o
