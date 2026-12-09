#!/bin/sh
# Публикация сайта на surge.sh: собираем чистую папку и заливаем.
SRC="/storage/emulated/0/Download/проекты/сайт-актировка"
OUT="/tmp/site-aktirovka"
rm -rf "$OUT" && mkdir -p "$OUT"
cp "$SRC"/index.html "$SRC"/style.css "$SRC"/script.js "$SRC"/icon.svg "$SRC"/aktirovka.apk "$SRC"/.nojekyll "$OUT"/
cp -r "$SRC"/app "$OUT"/
surge "$OUT" aktirovka.surge.sh
