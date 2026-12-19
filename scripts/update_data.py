#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Еженедельная индексация cars-data.js для АвтоСметы.

Только стандартная библиотека Python. Курсы валют используются как ограниченный
индекс импортной составляющей цены/обслуживания, а не как источник рыночных цен.
Для фактических предложений подключайте открытые дилерские XML/YML-фиды.
"""

import json
import re
import statistics
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "cars-data.js"
CBR_URL = "https://www.cbr-xml-daily.ru/daily_json.js"

# Добавляйте только прямые публичные URL XML/YML-фидов, доступные без авторизации.
# Пример: "https://dealer.example.ru/export/yml.xml"
DEALER_XML_FEEDS = []

# Доли валютной составляющей в цене импортного автомобиля и обслуживании.
PRICE_FX_EXPOSURE = 0.65
SERVICE_FX_EXPOSURE = 0.30
MAX_WEEKLY_PRICE_CHANGE = 0.15
MAX_WEEKLY_SERVICE_CHANGE = 0.10

CURRENCY_BY_BRAND = {
    "toyota": "JPY", "lexus": "JPY", "honda": "JPY",
    "nissan": "JPY", "mazda": "JPY", "mitsubishi": "JPY",
    "subaru": "JPY", "suzuki": "JPY", "daihatsu": "JPY",
    "bmw": "EUR", "mercedes-benz": "EUR", "mercedes": "EUR",
    "audi": "EUR", "volkswagen": "EUR", "vw": "EUR",
    "skoda": "EUR", "renault": "EUR", "porsche": "EUR",
    "volvo": "EUR", "peugeot": "EUR", "citroen": "EUR",
    "opel": "EUR", "fiat": "EUR", "exeed": "CNY",
    "haval": "CNY", "geely": "CNY", "chery": "CNY",
    "omoda": "CNY", "jaecoo": "CNY", "changan": "CNY",
    "jetour": "CNY", "tank": "CNY", "voyah": "CNY",
    "li auto": "CNY", "byd": "CNY", "gac": "CNY",
    "zeekr": "CNY", "hongqi": "CNY", "jac": "CNY",
    "great wall": "CNY", "tenet": "CNY", "belgee": "CNY",
    "kia": "USD", "hyundai": "USD", "genesis": "USD",
}

CURRENCY_KEYS = ("CNY", "USD", "EUR", "JPY")


def log(message):
    print("[АвтоСмета] " + str(message), flush=True)


def fetch_bytes(url, timeout=20, limit=15_000_000):
    """Каждый сетевой запрос изолирован: ошибка источника не прерывает запуск."""
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError("Разрешены только HTTP(S) URL")
        request = urllib.request.Request(
            url,
            headers={
                "User-Agent": "AvtoSmetaCatalogUpdater/1.0 (+GitHub Actions)",
                "Accept": "application/json, application/xml, text/xml, */*",
            },
        )
        with urllib.request.urlopen(request, timeout=timeout) as response:
            payload = response.read(limit + 1)
        if len(payload) > limit:
            raise ValueError("Ответ превышает допустимый размер")
        return payload
    except Exception as exc:
        log("Источник недоступен (" + url + "): " + str(exc))
        return None


def fetch_cbr_rates():
    payload = fetch_bytes(CBR_URL, timeout=15, limit=2_000_000)
    if not payload:
        return None
    try:
        data = json.loads(payload.decode("utf-8-sig"))
        valutes = data.get("Valute", {})
        rates = {}
        for code in CURRENCY_KEYS:
            item = valutes.get(code)
            if not isinstance(item, dict):
                raise ValueError("В ответе ЦБ отсутствует " + code)
            nominal = float(item.get("Nominal", 1))
            value = float(item["Value"])
            if nominal <= 0 or value <= 0:
                raise ValueError("Некорректное значение " + code)
            rates[code] = value / nominal
        log("Получены курсы ЦБ РФ: " + json.dumps(rates, ensure_ascii=False))
        return rates
    except Exception as exc:
        log("Не удалось разобрать ответ ЦБ РФ: " + str(exc))
        return None


def extract_js_array(source):
    """Извлекает JSON-массив window.CARS_DATA с учётом скобок в строках."""
    match = re.search(r"window\.CARS_DATA\s*=\s*\[", source)
    if not match:
        raise ValueError("В cars-data.js не найден window.CARS_DATA")
    start = source.find("[", match.start())
    in_string = False
    escaped = False
    depth = 0
    for pos in range(start, len(source)):
        char = source[pos]
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
            continue
        if char == '"':
            in_string = True
        elif char == "[":
            depth += 1
        elif char == "]":
            depth -= 1
            if depth == 0:
                raw = source[start:pos + 1]
                return json.loads(raw), start, pos + 1
    raise ValueError("Массив window.CARS_DATA не закрыт")


def extract_metadata(source):
    match = re.search(
        r"window\.CARS_DATA_META\s*=\s*(\{.*?\})\s*;",
        source,
        flags=re.DOTALL,
    )
    if not match:
        return {}, None
    try:
        return json.loads(match.group(1)), match.span()
    except Exception as exc:
        log("Метаданные повреждены, будут созданы заново: " + str(exc))
        return {}, match.span()


def normalize(value):
    value = str(value or "").lower().replace("ё", "е")
    value = re.sub(r"[^a-zа-я0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def brand_currency(car):
    brand = normalize(car.get("brand", ""))
    if brand in CURRENCY_BY_BRAND:
        return CURRENCY_BY_BRAND[brand]
    for known, currency in CURRENCY_BY_BRAND.items():
        if known in brand or brand in known:
            return currency
    name = normalize(car.get("name", ""))
    if any(token in name for token in ("haval", "geely", "chery", "changan", "tank")):
        return "CNY"
    return None


def clamp_ratio(ratio, max_change):
    if not isinstance(ratio, (int, float)) or ratio <= 0:
        return 1.0
    return max(1.0 - max_change, min(1.0 + max_change, ratio))


def weighted_fx_ratio(old_rates, new_rates, currency, exposure):
    if not old_rates or not new_rates:
        return 1.0
    old = old_rates.get(currency)
    new = new_rates.get(currency)
    if not old or not new or old <= 0 or new <= 0:
        return 1.0
    market_ratio = new / old
    return 1.0 + (market_ratio - 1.0) * exposure


def apply_currency_index(cars, metadata, current_rates):
    old_rates = {code: metadata.get("base_rate_" + code) for code in CURRENCY_KEYS}
    if not isinstance(old_rates, dict):
        log("Базовые курсы ещё не сохранены: первая загрузка только фиксирует базу.")
        for code, value in current_rates.items():
            metadata["base_rate_" + code] = value
        return

    for car in cars:
        if not isinstance(car, dict):
            continue
        currency = brand_currency(car)
        price_ratio = 1.0
        if currency:
            price_ratio = clamp_ratio(
                weighted_fx_ratio(old_rates, current_rates, currency, PRICE_FX_EXPOSURE),
                MAX_WEEKLY_PRICE_CHANGE,
            )
        service_currency = currency or "USD"
        service_ratio = clamp_ratio(
            weighted_fx_ratio(old_rates, current_rates, service_currency, SERVICE_FX_EXPOSURE),
            MAX_WEEKLY_SERVICE_CHANGE,
        )
        try:
            price = float(car.get("price", 0))
            if price > 0:
                car["price"] = int(round(price * price_ratio / 1000.0) * 1000)
        except (TypeError, ValueError):
            pass
        try:
            service = float(car.get("service", 0))
            if service > 0:
                car["service"] = int(round(service * service_ratio / 100.0) * 100)
        except (TypeError, ValueError):
            pass

    for code, value in current_rates.items():
        metadata["base_rate_" + code] = value
    log("Валютная индексация применена с ограничением недельного изменения.")


def collect_offer_values(root):
    """Извлекает пары (марка, модель, цена) из типичных YML offer."""
    offers = []
    for node in root.iter():
        tag = node.tag.split("}")[-1].lower()
        if tag not in ("offer", "vehicle", "car", "ad"):
            continue
        values = {}
        for child in list(node):
            key = child.tag.split("}")[-1].lower()
            values[key] = (child.text or "").strip()
        for key in ("vendor", "brand", "make"):
            if key in node.attrib:
                values["vendor"] = node.attrib[key]
        for key in ("model", "model_name"):
            if key in node.attrib:
                values["model"] = node.attrib[key]
        price_raw = values.get("price") or node.attrib.get("price")
        brand = values.get("vendor") or values.get("brand") or values.get("make")
        model = values.get("model") or values.get("name")
        if not price_raw or not model:
            continue
        try:
            price = float(re.sub(r"[^0-9.,]", "", price_raw).replace(",", "."))
        except (TypeError, ValueError):
            continue
        if price > 100_000:
            offers.append((normalize(brand), normalize(model), price))
    return offers


def load_dealer_offers():
    all_offers = []
    for url in DEALER_XML_FEEDS:
        payload = fetch_bytes(url, timeout=25, limit=25_000_000)
        if not payload:
            continue
        try:
            root = ET.fromstring(payload)
            offers = collect_offer_values(root)
            all_offers.extend(offers)
            log("Из XML-фида получено предложений: " + str(len(offers)))
        except Exception as exc:
            log("Ошибка XML-фида (" + url + "): " + str(exc))
    return all_offers


def offer_matches_car(offer, car):
    offer_brand, offer_model, _ = offer
    brand = normalize(car.get("brand", ""))
    full_name = normalize(car.get("name", ""))
    model = full_name
    if brand and model.startswith(brand):
        model = model[len(brand):].strip()
    if not offer_brand or not offer_model or not brand:
        return False
    if brand not in offer_brand and offer_brand not in brand:
        return False
    # Сравниваем модельные названия, не только марку.
    target_tokens = [x for x in model.split() if len(x) >= 2]
    offer_tokens = [x for x in offer_model.split() if len(x) >= 2]
    if not target_tokens or not offer_tokens:
        return False
    return " ".join(target_tokens[:2]) in offer_model or " ".join(offer_tokens[:2]) in model


def median_without_outliers(values):
    if len(values) < 3:
        return statistics.median(values) if values else None
    median = statistics.median(values)
    deviations = [abs(value - median) for value in values]
    mad = statistics.median(deviations)
    if mad == 0:
        filtered = [value for value in values if value == median]
    else:
        filtered = [value for value in values if abs(value - median) / mad <= 3.5]
    return statistics.median(filtered or values)


def apply_dealer_prices(cars, offers):
    updated = 0
    for car in cars:
        if not isinstance(car, dict):
            continue
        prices = [offer[2] for offer in offers if offer_matches_car(offer, car)]
        median_price = median_without_outliers(prices)
        if median_price and median_price > 100_000:
            car["price"] = int(round(median_price / 1000.0) * 1000)
            updated += 1
    log("Цены обновлены по дилерским XML-фидaм: " + str(updated))
    return updated


def render_file(source, cars, metadata, array_start, array_end, meta_span):
    array_text = json.dumps(cars, ensure_ascii=False, indent=2)
    result = source[:array_start] + array_text + source[array_end:]
    metadata_text = "window.CARS_DATA_META = " + json.dumps(
        metadata, ensure_ascii=False, indent=2, sort_keys=True
    ) + ";"
    if meta_span:
        start, end = meta_span
        # Смещение метаданных после замены массива пересчитывается по префиксу.
        old_prefix = source[:start]
        new_start = len(old_prefix)
        old_meta = source[start:end]
        result = result.replace(old_meta, metadata_text, 1)
        if metadata_text not in result:
            result = result[:new_start] + metadata_text + "\n" + result[new_start:]
    else:
        result = result.rstrip() + "\n\n" + metadata_text + "\n"
    date_line = 'window.LAST_UPDATED = "' + metadata["last_updated"] + '";'
    if re.search(r'window\.LAST_UPDATED\s*=\s*"[^"]*"\s*;', result):
        result = re.sub(
            r'window\.LAST_UPDATED\s*=\s*"[^"]*"\s*;',
            date_line,
            result,
            count=1,
        )
    else:
        result += date_line + "\n"
    return result


def main():
    if not DATA_FILE.exists():
        log("cars-data.js не найден; завершаю без изменений.")
        return

    try:
        source = DATA_FILE.read_text(encoding="utf-8")
        cars, array_start, array_end = extract_js_array(source)
        metadata, meta_span = extract_metadata(source)
        if not isinstance(cars, list) or not cars:
            raise ValueError("Каталог пуст или имеет неверный формат")
    except Exception as exc:
        log("Не удалось прочитать каталог; файл оставлен без изменений: " + str(exc))
        return

    data_refreshed = False
    rates = fetch_cbr_rates()
    if rates:
        data_refreshed = True
        try:
            apply_currency_index(cars, metadata, rates)
        except Exception as exc:
            log("Индексация валют пропущена, предыдущие значения сохранены: " + str(exc))
    else:
        log("Курсы недоступны: цены и обслуживание по валютному индексу не меняются.")

    try:
        offers = load_dealer_offers()
        if offers:
            changed_prices = apply_dealer_prices(cars, offers)
            if changed_prices:
                data_refreshed = True
    except Exception as exc:
        log("Обновление цен по дилерским фидам пропущено: " + str(exc))

    if data_refreshed:
        metadata["last_updated"] = datetime.now(timezone.utc).astimezone().strftime("%d.%m.%Y")
        metadata["last_updated_utc"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    else:
        metadata.setdefault("last_updated", "не обновлялось")
        log("Все источники недоступны: дата актуальности и значения оставлены прежними.")
    metadata.setdefault("source", "CBR FX + optional public dealer XML/YML feeds")
    metadata.setdefault("currency_index", "price exposure 65%; service exposure 30%; weekly caps 15% and 10%")

    try:
        updated_source = render_file(
            source, cars, metadata, array_start, array_end, meta_span
        )
        # Контрольная проверка: новый JS-массив должен оставаться валидным JSON.
        extract_js_array(updated_source)
        DATA_FILE.write_text(updated_source, encoding="utf-8", newline="\n")
        log("cars-data.js сохранён. Дата актуальности: " + metadata["last_updated"])
    except Exception as exc:
        log("Не удалось безопасно сохранить каталог: " + str(exc))
        return


if __name__ == "__main__":
    main()
