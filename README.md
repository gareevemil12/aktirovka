# Актировка — сайт приложения

Страница приложения и веб-версия: описание, установка, скачивание APK.

## Где живёт

- **https://aktirovka.surge.sh** — основной адрес
- **https://aktirovka.surge.sh/app/** — веб-версия (PWA, для iPhone)
- https://gareevemil12.github.io/aktirovka/ — копия на GitHub Pages
- aktirovka.is-a.dev — заявка на рассмотрении (PR 64958)

## Как устроена веб-версия

`app/` — отдельная страница: читает `data.json`, показывает актировку,
просит разрешение на уведомления и предлагает поставить на экран «Домой».

Данные готовит GitHub Actions (`.github/workflows/data.yml`) каждые 10 минут:
`tools/parse.py` читает sgnorilsk.ru и коммитит `data.json`.
Браузер берёт его с `https://gareevemil12.github.io/aktirovka/data.json`
(у GitHub Pages есть CORS, у самого sgnorilsk.ru — нет).

Ограничение: веб-страница проверяет только пока открыта — фон ей браузер
не даёт. Для фоновых уведомлений нужно приложение.

## Обновить сайт

```sh
sh deploy.sh          # surge (основной адрес)
git add -A && git commit -m "..." && git push   # GitHub Pages (копия)
```

Перед заливкой заменить `aktirovka.apk` и версию в `index.html`.

## Аккаунт surge

Логин и пароль — в `.surge-account.txt` (в git не попадает).
