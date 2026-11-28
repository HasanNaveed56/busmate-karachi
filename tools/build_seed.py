"""Builds backend/app/data/seed_data.json (+ CSV/JSON import files) from tools/routes_raw.txt.
Route names and stop ORDER come from the People's Bus / EV Bus route list.
Stop COORDINATES are approximate (hand-placed from the Think Transportation route map) - good for
nearby-stop search and map lines, NOT survey-grade. Replace with surveyed coordinates when available."""
import csv, json, re
from math import asin, cos, radians, sin, sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ALIAS = {
 "Khokrapar": "Khokhrapar", "Saudabd": "Saudabad Chowrangi", "Shafiq Morr": "Shafiq Mor", "Johar Morr": "Johar Mor",
 "UP More": "UP Mor", "Liaqautabad 10": "Liaquatabad 10 Number", "Agra Taj Colony": "Agra Taj", "Masjid e Ayesha": "Masjid-e-Ayesha",
 "Model Colony Mor": "Model Mor", "National stadium": "National Stadium", "Dolmen Mall Clifton": "Dolmen Mall",
 "Toll Plaza": "M9 Toll Plaza", "Gulsahan e Hadeed": "Gulshan e Hadeed", "Numaish Chowrangi": "Numaish", "Jinnah Brige": "Jinnah Bridge",
}
COORD = {  # name: (lat, lng)  approximate
 "Khokhrapar": (24.8700, 67.2250), "Naddi Kinara": (24.8650, 67.2380), "Saudabad Chowrangi": (24.8780, 67.2130), "RCD Ground": (24.8830, 67.2040),
 "Kalaboard": (24.8880, 67.1930), "Malir Halt": (24.8930, 67.1830), "Colony Gate": (24.9000, 67.1550), "Nata Khan Bridge": (24.8980, 67.1420),
 "Drigh Road Station": (24.8940, 67.1290), "PAF Base Faisal": (24.8850, 67.1150), "Laal Kothi": (24.8780, 67.0980), "Karsaz": (24.8710, 67.0780),
 "Nursery": (24.8640, 67.0630), "FTC": (24.8590, 67.0480), "Regent Plaza": (24.8530, 67.0330), "Metropole": (24.8500, 67.0260),
 "Fawwara Chowk": (24.8490, 67.0210), "Arts Council": (24.8480, 67.0160), "Shaheen Complex": (24.8470, 67.0110), "I.I.Chundrigar": (24.8480, 67.0050),
 "Tower": (24.8460, 66.9990), "Fisheries": (24.8420, 66.9850), "Dockyard": (24.8380, 66.9770), "Keamari": (24.8250, 66.9780),
 "Power House": (24.9790, 67.0460), "UP Mor": (24.9700, 67.0470), "Nagan Chowrangi": (24.9640, 67.0500), "Shafiq Mor": (24.9480, 67.0640),
 "Sohrab Goth": (24.9350, 67.0780), "Gulshan Chowrangi": (24.9200, 67.0930), "NIPA": (24.9140, 67.0960), "Johar Mor": (24.9180, 67.1200),
 "COD": (24.9040, 67.1260), "Shah Faisal Colony": (24.8830, 67.1620), "Singer Chowrangi": (24.8760, 67.1520), "Khaddi Stop": (24.8550, 67.1450),
 "Indus Hospital": (24.8320, 67.1150), "Sakhi Hasan": (24.9500, 67.0400), "5 Star Chowrangi": (24.9390, 67.0390), "KDA Chowrangi": (24.9300, 67.0370),
 "Board Office": (24.9170, 67.0300), "Nazimabad Eid Gah Ground": (24.9120, 67.0310), "Liaquatabad 10 Number": (24.9070, 67.0370), "Essa Nagri": (24.9010, 67.0500),
 "Civic Centre": (24.9000, 67.0720), "National Stadium": (24.8960, 67.0780), "Korangi Road": (24.8530, 67.0560), "KPT Interchange": (24.8380, 67.0600),
 "Brookes Chowrangi": (24.8360, 67.0850), "Korangi Crossing": (24.8350, 67.0980), "Nasir Jump": (24.8380, 67.1250),
 "Water Pump": (24.9320, 67.0680), "Ayesha Manzil": (24.9250, 67.0560), "Karimabad": (24.9190, 67.0480), "Laloo Khait": (24.8980, 67.0300),
 "Teen Hati": (24.8890, 67.0270), "Jehangir Road": (24.8800, 67.0280), "Numaish": (24.8720, 67.0330), "Mobile Market": (24.8680, 67.0270),
 "Urdu Bazar": (24.8640, 67.0220), "Civil Hospital": (24.8580, 67.0150), "City Court": (24.8540, 67.0120), "Light House": (24.8520, 67.0100), "Bolton Market": (24.8500, 67.0070),
 "Yousuf Goth": (24.9400, 66.9570), "Naval Colony": (24.9150, 66.9600), "Baldia": (24.9000, 66.9680), "Sher Shah": (24.8750, 66.9760),
 "Gulbai": (24.8620, 66.9790), "Agra Taj": (24.8560, 66.9840), "Daryabad": (24.8500, 66.9890), "Jinnah Bridge": (24.8420, 66.9940),
 "Hawksbay": (24.8500, 66.8800), "Mauripur": (24.8650, 66.9450),
 "Miran Nakka": (24.8800, 66.9980), "Gulistan Colony": (24.8720, 66.9930), "Bihar Colony": (24.8650, 66.9860), "Bahria Complex": (24.8380, 67.0010),
 "M.T.Khan Road": (24.8350, 67.0090), "PICD": (24.8300, 67.0170), "Submarine Chowk": (24.8230, 67.0250), "Bahria Complex 3": (24.8170, 67.0330),
 "Khadda Market": (24.8100, 67.0390), "Abdullah Shah Ghazi": (24.8000, 67.0360), "Bilawal Chowrangi": (24.7950, 67.0270), "Ziauddin Hospital": (24.7960, 67.0200),
 "Shireen Jinnah Colony": (24.7990, 67.0130),
 "Frere Hall": (24.8470, 67.0310), "Teen Talwar": (24.8300, 67.0330), "Do Talwar": (24.8200, 67.0370), "Dolmen Mall": (24.8030, 67.0300),
 "Clock Tower DHA": (24.8070, 67.0620), "26 Street": (24.8100, 67.0650), "Masjid-e-Ayesha": (24.8200, 67.0700), "Rahat Park": (24.8260, 67.0750),
 "CBM University": (24.8220, 67.1050), "Parco": (24.8150, 67.1200), "Ibrahim Hyderi": (24.7960, 67.1550),
 "Malir 15": (24.8830, 67.1880), "Malir Mandir": (24.8790, 67.1890), "Malir Session Court": (24.8750, 67.1900), "Murghi Khana": (24.8600, 67.1960),
 "Quaidabad": (24.8480, 67.2000), "Dawood Chowrangi": (24.8470, 67.1800), "Babar Market": (24.8470, 67.1650), "Landhi Road": (24.8440, 67.1480),
 "Qayyumabad": (24.8400, 67.0700), "Defence Mor": (24.8370, 67.0540), "National Medical Center": (24.8450, 67.0470), "Gora Qabristan": (24.8520, 67.0470),
 "Jutt Land": (24.8540, 67.0380), "Lines Area": (24.8540, 67.0310), "Army Public School": (24.8560, 67.0270), "Lucky Star Saddar": (24.8590, 67.0230),
 "Gulshan e Hadeed": (24.8200, 67.3500), "Salah Uddin Ayubi Road": (24.8230, 67.3380), "Allah Wali Chowrangi": (24.8260, 67.3260), "National Highway 5": (24.8290, 67.3140),
 "Steel Mill More": (24.8320, 67.3020), "Port Bin Qasim More": (24.8350, 67.2900), "Razzakabad": (24.8380, 67.2780), "Abdullah Goth": (24.8400, 67.2660),
 "Chowkundi More": (24.8420, 67.2540), "Fast University": (24.8440, 67.2420), "Bhains Colony More": (24.8450, 67.2300), "Manzil Pump": (24.8460, 67.2150),
 "Prince Aly Boys School": (24.8660, 67.1930), "Nadra Center Malir": (24.8710, 67.1910),
 "CMH Malir Cantt": (24.9370, 67.1950), "Tank Chowk": (24.9300, 67.1900), "Model Mor": (24.9200, 67.1800), "Jinnah Ave": (24.9120, 67.1700),
 "Airport": (24.9060, 67.1600), "DHA Phase 1": (24.8330, 67.0720),
 "Bahria Town": (25.0250, 67.2950), "Dumba Goth": (25.0080, 67.2150), "M9 Toll Plaza": (24.9920, 67.1750), "Baqai University": (24.9650, 67.1750),
 "Malir Cantt Gate 5": (24.9470, 67.1900), "Malir Cantt Gate 6": (24.9400, 67.1900),
 "Malir Cantt Check Post 5": (24.9480, 67.1830), "Rim Jhim Tower": (24.9450, 67.1650), "Safoora Chowrangi": (24.9400, 67.1500), "Mausamiyat Chowrangi": (24.9350, 67.1380),
 "Kamran Chowrangi": (24.9300, 67.1300), "Darul Sehat Hospital": (24.9240, 67.1250), "Johar Chowrangi": (24.9190, 67.1220), "Millennium Mall": (24.9100, 67.1130),
 "Dalmia Road": (24.9040, 67.1000), "Bahria University": (24.8970, 67.0870), "Aga Khan Hospital": (24.8940, 67.0730), "Liaquat National Hospital": (24.8930, 67.0680),
 "PIB Colony": (24.8900, 67.0580), "Jail Chowrangi": (24.8870, 67.0490), "Dawood Engineering University": (24.8840, 67.0420), "Islamia College": (24.8800, 67.0380),
 "People Secretariat Chowrangi": (24.8760, 67.0350),
 "Jamali Pull": (24.9820, 67.1420), "New Sabzi Mandi": (24.9680, 67.1150), "Al Asif": (24.9560, 67.0990), "DHA City": (25.0100, 67.3500),
}
TYPE_NAMES = {"red_bus": "Red Bus", "ev_bus": "EV Bus"}

def km(a, b):
    p1, p2 = radians(a[0]), radians(b[0])
    h = sin((p2 - p1) / 2) ** 2 + cos(p1) * cos(p2) * sin(radians(b[1] - a[1]) / 2) ** 2
    return 6371 * 2 * asin(sqrt(h))

def canon(n):
    n = n.strip()
    return ALIAS.get(n, n)

routes, rstops, used = [], [], []
for line in (ROOT / "tools/routes_raw.txt").read_text(encoding="utf-8").splitlines():
    if not line.strip(): continue
    code, label, ttype, name, stops = line.split("|")
    names = []
    for s in stops.split(","):
        c = canon(s)
        if c == "Tower and Keamari": names += ["Tower", "Keamari"]
        else: names.append(c)
    dedup = [n for i, n in enumerate(names) if i == 0 or n != names[i - 1]]
    miss = [n for n in dedup if n not in COORD]
    assert not miss, (code, miss)
    short = re.sub(r"\s*\(.*?\)", "", label)
    routes.append(dict(route_code=code, route_name=name, transport_type=ttype, origin_name=dedup[0], destination_name=dedup[-1],
                       direction="outbound", service_status="active", data_verified=True,
                       note="Temporary change in service" if "Temporary" in label else None))
    cum, prev = 0.0, None
    for i, n in enumerate(dedup, 1):
        if prev: cum += km(COORD[prev], COORD[n]) * 1.3   # road factor
        rstops.append(dict(route_code=code, direction="outbound", stop_code=re.sub(r"[^A-Z0-9]+", "-", n.upper()).strip("-")[:30],
                           stop_sequence=i, distance_from_origin_km=round(cum, 2), arrival_offset_minutes=round(cum / 18 * 60)))  # ~18 km/h average
        prev = n
        if n not in used: used.append(n)
    routes[-1]["estimated_duration_minutes"] = max(1, round(cum / 18 * 60))

stops = [dict(stop_code=re.sub(r"[^A-Z0-9]+", "-", n.upper()).strip("-")[:30], stop_name=n, latitude=COORD[n][0], longitude=COORD[n][1], address=None, landmark=None) for n in used]
codes = [s["stop_code"] for s in stops]; assert len(codes) == len(set(codes)), "stop code collision"

out = ROOT / "backend/app/data"; out.mkdir(parents=True, exist_ok=True)
(out / "seed_data.json").write_text(json.dumps(dict(routes=routes, stops=stops, route_stops=rstops,
    headway_minutes=15, first_departure="07:00", last_departure="22:00",
    fares=[dict(fare_type="Up to 15 km", amount="80.00"), dict(fare_type="Above 15 km", amount="120.00")]), indent=1, ensure_ascii=False), encoding="utf-8")
tpl = ROOT / "backend/templates/karachi"; tpl.mkdir(parents=True, exist_ok=True)
(tpl / "routes.json").write_text(json.dumps({"routes": [{k: v for k, v in r.items() if k != "note"} for r in routes]}, indent=1), encoding="utf-8")
for fn, rows in (("stops.csv", stops), ("route_stops.csv", rstops)):
    with open(tpl / fn, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
print(len(routes), "routes,", len(stops), "stops,", len(rstops), "route-stops")
