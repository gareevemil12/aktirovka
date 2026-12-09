# Актировка — сайт приложения

Страница приложения «Актировка»: описание, установка и кнопка скачивания APK.

## Где живёт

- **https://aktirovka.surge.sh** — основной адрес (surge.sh)
- https://gareevemil12.github.io/aktirovka/ — копия на GitHub Pages
- aktirovka.is-a.dev — заявка на рассмотрении (PR 64958)

## Обновить сайт

```sh
# surge (основной)
surge "/storage/emulated/0/Download/проекты/сайт-актировка" aktirovka.surge.sh

# GitHub Pages (копия)
git add -A && git commit -m "..." && git push
```

Перед заливкой заменить `aktirovka.apk` и версию в `index.html`.

## Аккаунт surge

Логин и пароль — в `.surge-account.txt` (в git не попадает).
