#!/bin/zsh
# semua.sh <folder> — screenshot semua layar (dipakai untuk before & after)
T=${0:A:h}; D=$1; mkdir -p $D
export JEDA=2.2
$T/shot.sh $D 00-reset keluar >/dev/null
for i in 0 1 2 3 4 5; do JEDA=2.8 $T/shot.sh $D 01-onboarding-$i onb/$i >/dev/null; done
$T/shot.sh $D 02-masuk masuk/masuk >/dev/null
$T/shot.sh $D 03-daftar masuk/daftar >/dev/null
JEDA=3 $T/shot.sh $D 00-reset tamu kosong >/dev/null
$T/shot.sh $D 04-home-kosong layar/home >/dev/null
$T/shot.sh $D 05-calendar-kosong layar/calendar >/dev/null
$T/shot.sh $D 06-quest-kosong layar/quest >/dev/null
$T/shot.sh $D 07-dashboard-kosong layar/dashboard >/dev/null
$T/shot.sh $D 08-create layar/create >/dev/null
JEDA=2.5 $T/shot.sh $D 10-home contoh layar/home >/dev/null
$T/shot.sh $D 11-calendar layar/calendar >/dev/null
$T/shot.sh $D 12-calendar-script "layar/calendar?scriptId=pertama" >/dev/null
$T/shot.sh $D 13-quest layar/quest >/dev/null
$T/shot.sh $D 14-dashboard layar/dashboard >/dev/null
$T/shot.sh $D 15-akun layar/akun >/dev/null
JEDA=3 $T/shot.sh $D 16-record "layar/record?scriptId=pertama" >/dev/null
$T/shot.sh $D 20-panjang-home kosong panjang "nama/Muhammad%20Rizky%20Pratama%20Wijayakusuma%20Ananda%20Putra" layar/home >/dev/null
$T/shot.sh $D 21-panjang-calendar "layar/calendar?scriptId=pertama" >/dev/null
$T/shot.sh $D 22-panjang-akun layar/akun >/dev/null
JEDA=3 $T/shot.sh $D 23-panjang-record "layar/record?scriptId=pertama" >/dev/null
$T/shot.sh $D 00-reset kosong nama/Kreator layar/home >/dev/null
rm -f $D/00-reset.png
ls $D | wc -l
