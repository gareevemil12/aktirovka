#!/usr/bin/env python3
"""Разбор страницы «Погода, Актировки и сообщения ГО и ЧС» в data.json.

То же самое, что делает приложение на Java, только для веб-версии.
Запускается на GitHub Actions каждые 10 минут.
"""
import datetime
import html as htmlmod
import json
import re
import sys
import time
import urllib.request

SRC = "https://sgnorilsk.ru/pogoda/"
UA = ("Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36")

DATE = re.compile(r"(\d{2}\.\d{2}\.\d{4})")
AT = re.compile(r"по состоянию на\s+(\d{1,2}:\d{2})\s+(\d{2}\.\d{2}\.\d{4})")
SHIFT = re.compile(r"(\d)\s*-\s*(?:ой|й|я|ую)\s+смен")
CLASSES = re.compile(r"с\s+(\d+)\s+по\s+(\d+)\s+класс")
ROWS = re.compile(r"(Центральный район|Оганер|Талнах|Кайеркан)\s+"
                  r"(\d+\s*[-\u2013\u2014]\s*\d+)\s*класс")
TEMP_BLOCK = re.compile(r"Температура воздуха([^.]{0,160})", re.I)
TEMP_RANGE = re.compile(r"(-?\d+\s*[\u2026.]{1,3}\s*-?\d+)")
TEMP_DAY = re.compile(r"дн[\u0435\u0451]м", re.I)
TEMP_NIGHT = re.compile(r"ноч[ью]?", re.I)


def find_temp(full):
    """Прогноз из фразы «Температура воздуха ... днем -17…-22°С».
    Сайт пишет по-разному: «днем», «ночью», «ночь ю», просто диапазон."""
    m = TEMP_BLOCK.search(full)
    if not m:
        return ""
    block = m.group(1)
    for label in (TEMP_DAY, TEMP_NIGHT):
        lm = label.search(block)
        if lm:
            r = TEMP_RANGE.search(block, lm.end())
            if r:
                return r.group(1)
    r = TEMP_RANGE.search(block)
    return r.group(1) if r else ""
WIND = re.compile(r"[Вв]етер\s*:?\s*((?:до\s*)?\d+(?:\s*[-\u2013\u2014]\s*\d+)?\s*м/\s*с)")
NOWT = re.compile(r'content="\u041d\u043e\u0440\u0438\u043b\u044c\u0441\u043a[^"]{0,90}?(-\d+)\u00b0')

TZ = datetime.timezone(datetime.timedelta(hours=7))  # Норильск


def today():
    return datetime.datetime.now(TZ).strftime("%d.%m.%Y")


def strip(s):
    t = re.sub(r"(?s)<script.*?</script>", " ", s)
    t = re.sub(r"(?s)<style.*?</style>", " ", t)
    t = re.sub(r"<[^>]+>", " ", t)
    t = htmlmod.unescape(t)
    t = t.replace("\u00a0", " ")
    return re.sub(r"\s+", " ", t).strip()


def fetch():
    req = urllib.request.Request(SRC, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "ru-RU,ru;q=0.9",
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def parse(page):
    info = {
        "active": False, "date": "", "at": "", "shift": "", "classes": "",
        "text": "", "temp": "", "wind": "", "now": "", "rows": [],
        "ts": int(time.time() * 1000), "sig": "", "error": "",
    }

    m = NOWT.search(page)
    if m:
        info["now"] = m.group(1)

    start = page.find('id="aktirovki"')
    sec = page[start:start + 14000] if start >= 0 else page
    t = strip(sec)

    mark = t.find("\u0418\u041d\u0424\u041e\u0420\u041c\u0410\u0426\u0418\u042f \u041e\u0411 \u0410\u041a\u0422\u0418\u0420\u041e\u0412\u041a\u0410\u0425")
    body = t[mark + 25:] if mark >= 0 else t

    d = DATE.search(t)
    if d:
        info["date"] = d.group(1)

    seen = set()
    for r in ROWS.finditer(body):
        name = r.group(1)
        if name in seen:
            continue
        seen.add(name)
        info["rows"].append([name, r.group(2).replace(" ", "")])

    a = AT.search(body)
    if a:
        info["at"] = a.group(1)
        # дата самого объявления важнее даты в шапке страницы:
        # иначе вчерашняя актировка выглядит сегодняшней
        info["date"] = a.group(2)

    p = body.find("\u0434\u043e\u043f\u0443\u0441\u043a\u0430\u0435\u0442\u0441\u044f \u043d\u0435 \u043f\u043e\u0441\u0435\u0449\u0430\u0442\u044c")
    if p < 0:
        p = body.find("\u043d\u0435 \u043f\u043e\u0441\u0435\u0449\u0430\u0442\u044c \u0437\u0430\u043d\u044f\u0442\u0438\u044f")
    if p < 0:
        p = body.find("\u0437\u0430\u043d\u044f\u0442\u0438\u044f \u043e\u0442\u043c\u0435\u043d\u044f\u044e\u0442\u0441\u044f")

    if p >= 0:
        s = body.rfind(". ", 0, p)
        e = body.find(". ", p)
        frm = s + 2 if s >= 0 else max(0, p - 500)
        to = e + 1 if e >= 0 else min(len(body), p + 500)
        info["text"] = body[frm:to].strip()
        info["active"] = True
    else:
        info["text"] = body[:400] + ("\u2026" if len(body) > 400 else "")

    sm = SHIFT.search(body)
    if sm:
        info["shift"] = sm.group(1) + "-\u044f \u0441\u043c\u0435\u043d\u0430"

    cm = CLASSES.search(body)
    if cm:
        info["classes"] = cm.group(1) + "\u2013" + cm.group(2)
    if not info["classes"] and info["rows"]:
        info["classes"] = info["rows"][0][1].replace("-", "\u2013")

    full = strip(page)
    temp = find_temp(full)
    if temp:
        info["temp"] = re.sub(r"\s+", "", temp)

    wm = WIND.search(full)
    if wm:
        info["wind"] = re.sub(r"\s*м/\s*с", " м/с", re.sub(r"\s+", " ", wm.group(1))).strip()

    info["active"] = bool(info["active"] and info["date"] == today())
    info["sig"] = ("akt" if info["active"] else "none") + "|" + info["date"] + "|" + info["text"]
    return info


def main():
    source = sys.argv[1] if len(sys.argv) > 1 else None
    try:
        page = open(source, encoding="utf-8", errors="replace").read() if source else fetch()
        info = parse(page)
    except Exception as e:  # сеть отвалилась — прошлый data.json остаётся
        print("ошибка: %s" % e, file=sys.stderr)
        sys.exit(1)

    print(json.dumps(info, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
