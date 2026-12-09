# Актировка — сайт приложения

Страница приложения «Актировка» для Норильска: описание, установка и кнопка скачивания APK.

- `index.html` — страница
- `style.css` — оформление
- `script.js` — мелкие эффекты
- `aktirovka.apk` — собранное приложение (версия 1.6)
- `icon.svg` — иконка вкладки

## Обновить APK

Пересобрать приложение в `../aktirovka`, потом:

```sh
cp /root/Актировка.apk aktirovka.apk
git add aktirovka.apk && git commit -m "APK 1.6" && git push
```

GitHub Pages собирается из ветки `main`, папка `/`.
