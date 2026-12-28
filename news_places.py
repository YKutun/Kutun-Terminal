"""Place a news headline on the world map from explicit place references.

A story is pinned only when the headline names one event location. A country that is
only mentioned, or two event locations of equal strength, stays off the map and is
listed instead. Coordinates are country centroids computed from the local Natural
Earth file. City and region names are labels; the marker stays at country level.
Nothing here invents a street address, a severity or a market impact.
"""
from __future__ import annotations

import json
import os
import re

GEO = os.path.join("world", "ne_110m_admin_0_countries.geojson")

# Extra names for countries already in the Natural Earth file. The file's own
# ADMIN, NAME and NAME_LONG are added automatically.
ALIASES = {
    "United States of America": ["United States", "U.S.", "U.S", "USA", "US", "America", "American", "Americans", "Washington"],
    "United Kingdom": ["UK", "U.K.", "Britain", "British", "England", "Scotland", "Wales", "London"],
    "Russia": ["Russian", "Russians", "Moscow"],
    "China": ["Chinese", "Beijing"],
    "Iran": ["Iranian", "Iranians", "Tehran"],
    "Israel": ["Israeli", "Israelis"],
    "Palestine": ["Palestinian", "Palestinians", "Gaza", "West Bank"],
    "Lebanon": ["Lebanese", "Beirut"],
    "Ukraine": ["Ukrainian", "Ukrainians", "Kyiv", "Kiev", "Zaporizhzhia"],
    "Yemen": ["Yemeni", "Taiz"],
    "Saudi Arabia": ["Saudi", "Saudis", "Riyadh"],
    "Syria": ["Syrian", "Damascus"],
    "Iraq": ["Iraqi", "Baghdad"],
    "Turkey": ["Turkish", "Ankara", "Istanbul"],
    "Egypt": ["Egyptian", "Cairo"],
    "Qatar": ["Qatari", "Doha"],
    "United Arab Emirates": ["UAE", "Dubai", "Abu Dhabi"],
    "Canada": ["Canadian", "Canadians", "Ottawa"],
    "Mexico": ["Mexican"],
    "Brazil": ["Brazilian"],
    "Argentina": ["Argentine", "Argentinian"],
    "Chile": ["Chilean"],
    "Nigeria": ["Nigerian", "Nigerians"],
    "South Africa": ["South African"],
    "India": ["Indian"],
    "Pakistan": ["Pakistani"],
    "Afghanistan": ["Afghan"],
    "Japan": ["Japanese", "Tokyo"],
    "South Korea": ["Korean", "Seoul", "Republic of Korea"],
    "North Korea": ["North Korean", "Pyongyang"],
    "Taiwan": ["Taiwanese", "Taipei"],
    "Australia": ["Australian"],
    "Germany": ["German", "Berlin"],
    "France": ["French", "Paris"],
    "Italy": ["Italian", "Rome"],
    "Spain": ["Spanish", "Madrid"],
    "Netherlands": ["Dutch", "Amsterdam"],
    "Belgium": ["Belgian", "Brussels"],
    "Poland": ["Polish", "Warsaw"],
    "Finland": ["Finnish", "Helsinki"],
    "Sweden": ["Swedish", "Stockholm"],
    "Norway": ["Norwegian", "Oslo"],
    "Denmark": ["Danish", "Copenhagen"],
    "Estonia": ["Estonian"],
    "Serbia": ["Serbian", "Belgrade"],
    "Greece": ["Greek", "Athens"],
    "Switzerland": ["Swiss"],
    "Austria": ["Austrian", "Vienna"],
    "Hungary": ["Hungarian"],
    "Romania": ["Romanian"],
    "Cuba": ["Cuban", "Havana"],
    "Venezuela": ["Venezuelan", "Caracas"],
    "Sudan": ["Sudanese", "Darfur", "Khartoum"],
    "Haiti": ["Haitian"],
    "Indonesia": ["Indonesian", "Jakarta"],
    "Vietnam": ["Vietnamese"],
    "Philippines": ["Filipino", "Manila"],
    "Thailand": ["Thai", "Bangkok"],
    "Malaysia": ["Malaysian"],
    "Singapore": [],
    "New Zealand": [],
    "Ireland": ["Irish", "Dublin"],
    "Portugal": ["Portuguese"],
    "Czechia": ["Czech", "Czech Republic"],
    "Slovakia": ["Slovak"],
    "Bulgaria": ["Bulgarian"],
    "Croatia": ["Croatian"],
    "Lithuania": ["Lithuanian"],
    "Latvia": ["Latvian"],
    "Belarus": ["Belarusian"],
    "Kazakhstan": ["Kazakh"],
    "Azerbaijan": ["Azerbaijani"],
    "Armenia": ["Armenian"],
    "Georgia": [],  # handled as ambiguous below
    "Jordan": ["Jordanian"],
    "Kuwait": ["Kuwaiti"],
    "Oman": ["Omani"],
    "Bahrain": ["Bahraini"],
    "Libya": ["Libyan"],
    "Algeria": ["Algerian"],
    "Morocco": ["Moroccan"],
    "Tunisia": ["Tunisian"],
    "Ethiopia": ["Ethiopian"],
    "Kenya": ["Kenyan"],
    "Somalia": ["Somali"],
    "Democratic Republic of the Congo": ["Congo", "DRC"],
    "Myanmar": ["Burma"],
    "Bangladesh": ["Bangladeshi"],
    "Sri Lanka": [],
    "Nepal": ["Nepali"],
}

# Names that are not a country on their own. They label the marker; the pin stays on the country.
PLACES = {
    "Beirut": "Lebanon", "Hay Madi": "Lebanon", "Gaza": "Palestine", "West Bank": "Palestine",
    "Kyiv": "Ukraine", "Kiev": "Ukraine", "Zaporizhzhia": "Ukraine",
    "Taiz": "Yemen", "Riyadh": "Saudi Arabia", "Saudi Capital": "Saudi Arabia", "Tehran": "Iran", "Moscow": "Russia",
    "Darfur": "Sudan", "London": "United Kingdom", "Washington": "United States of America",
    "Hormuz": "",  # a strait, not a country: listed, not pinned, unless a country is also the event site
}

# A bare "Georgia" is a country and a US state. Do not guess.
AMBIGUOUS_NAMES = {"Georgia"}
# Adjectives name a country without saying the event happened there.
DEMONYMS = {
    "American", "Americans", "British", "Russian", "Russians", "Chinese", "Iranian", "Iranians",
    "Israeli", "Israelis", "Palestinian", "Palestinians", "Lebanese", "Ukrainian", "Ukrainians",
    "Yemeni", "Saudi", "Saudis", "Syrian", "Iraqi", "Turkish", "Egyptian", "Qatari", "Canadian",
    "Canadians", "Mexican", "Brazilian", "Argentine", "Argentinian", "Chilean", "Nigerian",
    "Nigerians", "South African", "Indian", "Pakistani", "Afghan", "Japanese", "Korean",
    "North Korean", "Taiwanese", "Australian", "German", "French", "Italian", "Spanish", "Dutch",
    "Belgian", "Polish", "Finnish", "Swedish", "Norwegian", "Danish", "Estonian", "Serbian",
    "Greek", "Swiss", "Austrian", "Hungarian", "Romanian", "Cuban", "Venezuelan", "Sudanese",
    "Haitian", "Indonesian", "Vietnamese", "Filipino", "Thai", "Malaysian", "Irish", "Portuguese",
    "Czech", "Slovak", "Bulgarian", "Croatian", "Lithuanian", "Latvian", "Belarusian", "Kazakh",
    "Azerbaijani", "Armenian", "Jordanian", "Kuwaiti", "Omani", "Bahraini", "Libyan", "Algerian",
    "Moroccan", "Tunisian", "Ethiopian", "Kenyan", "Somali", "Bangladeshi", "Nepali",
}

EVENT_BEFORE = re.compile(
    r"\b(in|into|near|outside|across|toward|towards)\s+(?:\w+\s+){0,2}$", re.I)
EVENT_AFTER = re.compile(r"^'s\b|^’s\b")
ACTOR = re.compile(
    r"\b(strikes?|attacks?|hits?|pounds?|bombs?|invades?|targets?)\s+(?:on\s+)?(?:\w+\s+){0,2}$", re.I)

_index = None


def _rings(geom):
    if not geom:
        return []
    if geom["type"] == "Polygon":
        return [geom["coordinates"][0]]
    if geom["type"] == "MultiPolygon":
        return [poly[0] for poly in geom["coordinates"] if poly]
    return []


def _centroid(ring):
    area = cx = cy = 0.0
    for i in range(len(ring) - 1):
        x1, y1 = ring[i][0], ring[i][1]
        x2, y2 = ring[i + 1][0], ring[i + 1][1]
        cross = x1 * y2 - x2 * y1
        area += cross
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    if abs(area) < 1e-12:
        xs = [p[0] for p in ring]
        ys = [p[1] for p in ring]
        return [sum(xs) / len(xs), sum(ys) / len(ys)], 0.0
    area *= 0.5
    return [cx / (6 * area), cy / (6 * area)], abs(area)


def load_countries(path=GEO):
    with open(path, encoding="utf-8") as fh:
        geo = json.load(fh)
    out = {}
    for feat in geo["features"]:
        props = feat["properties"]
        name = props.get("ADMIN") or props.get("NAME")
        best, best_area = None, -1.0
        for ring in _rings(feat.get("geometry")):
            point, area = _centroid(ring)
            if area > best_area:
                best, best_area = point, area
        if not name or not best:
            continue
        out[name] = {
            "name": name,
            "id": props.get("ADM0_A3") or props.get("ISO_A3") or name,
            "lon": round(best[0], 4),
            "lat": round(best[1], 4),
            "names": {name, props.get("NAME") or name, props.get("NAME_LONG") or name},
        }
    return out


def _alias_key(country, countries):
    if country in ALIASES:
        return country
    info = countries.get(country) or {}
    for key in ALIASES:
        if key in info.get("names", ()) or key == info.get("name"):
            return key
    # Natural Earth ADMIN can be longer than the common name, e.g. Republic of Serbia.
    for key in ALIASES:
        if key.lower() in country.lower():
            return key
    return country


def _compile(countries):
    rows = []
    for country, info in countries.items():
        names = set(info["names"]) | set(ALIASES.get(_alias_key(country, countries), []))
        for alias in names:
            if not alias or alias in AMBIGUOUS_NAMES:
                continue
            rows.append((alias, country, "country" if alias in info["names"] or alias == country else "alias"))
    for place, country in PLACES.items():
        rows.append((place, country, "place"))
    rows.sort(key=lambda r: len(r[0]), reverse=True)
    compiled = []
    for alias, country, kind in rows:
        flags = 0 if alias.isupper() and len(alias) <= 3 else re.I
        compiled.append((re.compile(r"(?<![A-Za-z])" + re.escape(alias) + r"(?![A-Za-z])", flags), alias, country, kind))
    return compiled


def index(path=GEO):
    global _index
    if _index is None:
        countries = load_countries(path)
        _index = (countries, _compile(countries))
    return _index


def _role(headline, start, end, kind):
    before = headline[:start]
    after = headline[end:]
    if kind == "demonym":
        return "mention"
    if kind == "place" or EVENT_BEFORE.search(before) or EVENT_AFTER.search(after) or ACTOR.search(before):
        return "event"
    if kind in ("country", "alias") and (start == 0 or before.endswith((": ", " — ", " - "))):
        return "subject"
    return "mention"


def locate(headline, path=GEO):
    """Return a location record for one headline."""
    text = headline or ""
    countries, patterns = index(path)
    hits = []
    taken = []
    for rx, alias, country, kind in patterns:
        for m in rx.finditer(text):
            if any(m.start() < b and m.end() > a for a, b in taken):
                continue
            taken.append((m.start(), m.end()))
            use = "place" if alias in PLACES else ("demonym" if alias in DEMONYMS or m.group(0) in DEMONYMS else kind)
            role = _role(text, m.start(), m.end(), use)
            # "U.S. Embassy in Iraq" names the embassy's owner, not the event site.
            if re.match(r"\s+Embassy\b", text[m.end():]):
                role = "mention"
            hits.append({
                "text": m.group(0),
                "alias": alias,
                "country": country,
                "kind": use,
                "role": role,
            })
    if re.search(r"(?<![A-Za-z])Georgia(?![A-Za-z])", text) and not re.search(r"\b(Tbilisi|Caucasus)\b", text):
        return _record("ambiguous", [], hits, "Georgia can mean the country or the US state.")
    events = []
    for hit in hits:
        if hit["role"] == "event" and hit["country"] and hit["country"] not in events:
            events.append(hit["country"])
    subjects = []
    for hit in hits:
        if hit["role"] == "subject" and hit["country"] and hit["country"] not in subjects:
            subjects.append(hit["country"])
    mentions = []
    for hit in hits:
        if hit["country"] and hit["country"] not in events and hit["country"] not in mentions:
            mentions.append(hit["country"])
    # A country that only opens the headline is the topic when no other country is named.
    if not events and len(subjects) == 1 and mentions == subjects:
        events = subjects
        mentions = []
    if len(events) > 1:
        # "in Serbia ... Russia's friends": keep the place introduced by in/near, not a possessive actor.
        situated = []
        for hit in hits:
            if hit["role"] == "event" and hit["country"] in events and hit["country"] not in situated:
                before = text[:text.find(hit["text"])]
                if EVENT_BEFORE.search(before) or hit["kind"] == "place" or ACTOR.search(before):
                    situated.append(hit["country"])
        if len(situated) == 1:
            events = situated
            mentions = [c for c in mentions if c not in events]
        else:
            return _record("ambiguous", events, hits, "More than one event location: " + ", ".join(events) + ".")
    if len(events) == 1:
        country = events[0]
        info = countries.get(country)
        if not info:
            return _record("unlocated", [], hits, "The named place is not in the country file.")
        places = [h["text"] for h in hits if h["country"] == country and h["role"] in ("event", "subject")]
        return {
            "status": "located",
            "role": "event",
            "country": country,
            "id": info["id"],
            "lon": info["lon"],
            "lat": info["lat"],
            "precision": "country",
            "places": places or [country],
            "mentions": [c for c in mentions if c != country],
            "reason": "Event location from " + ", ".join(places or [country]) + ". Marker is the country centroid from Natural Earth, not a street address.",
        }
    if mentions:
        return _record("mentioned", mentions, hits, "Country named, but not as the place of an event.")
    if any(h["alias"] == "Hormuz" for h in hits):
        return _record("unlocated", [], hits, "Hormuz is a strait. No country was named as the event location.")
    return _record("unlocated", [], hits, "No explicit place reference.")


def _record(status, countries, hits, reason):
    return {
        "status": status,
        "role": "mention" if status == "mentioned" else "",
        "country": "",
        "id": "",
        "lon": None,
        "lat": None,
        "precision": "",
        "places": [h["text"] for h in hits],
        "mentions": countries,
        "reason": reason,
    }


def attach(story, path=GEO):
    story["location"] = locate(story.get("headline") or "", path)
    return story
