"""Render the deterministic UTC release step function, using only Python's stdlib."""
import json
import sys
from datetime import datetime
from pathlib import Path

AUDIT = Path(__file__).resolve().parent.parent
INPUT = Path(sys.argv[1]) if len(sys.argv) > 1 else AUDIT / "evidence/release-events.json"
data = json.loads(INPUT.read_text())
events = data["events"]
interval = data["intervals"][0]


def date(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def plot(left, top, width, height, start, end, ymin, ymax, y_ticks, x_ticks, show_band=True):
    start, end = date(start), date(end)

    def x(at):
        return left + (date(at) - start) / (end - start) * width

    def y(value):
        return top + height * (ymax - value) / (ymax - ymin)

    right, bottom = left + width, top + height
    if show_band:
        mid = y(6.25)
        band_height = y(6.15) - mid
        elements.append(f'<rect x="{left}" y="{mid:.2f}" width="{width}" height="{band_height:.2f}" fill="#f4dfa0"/>')
        if ymin >= 6:
            begin, finish = x(interval["inclusiveStart"]), x(interval["exclusiveEnd"])
            elements.append(f'<rect x="{begin:.2f}" y="{top}" width="{finish-begin:.2f}" height="{height}" fill="#17605c" fill-opacity=".10"/>')

    for value in y_ticks:
        line = y(value)
        elements.append(f'<path d="M{left},{line:.2f}H{right}" stroke="#dbe1e6"/>')
        elements.append(f'<text x="{left-10}" y="{line+4:.2f}" text-anchor="end">{value:g}</text>')
    for at, label in x_ticks:
        position = x(at)
        elements.append(f'<path d="M{position:.2f},{bottom}v5" stroke="#526271"/>')
        elements.append(f'<text x="{position:.2f}" y="{bottom+22}" text-anchor="middle">{label}</text>')

    elements.append(f'<path d="M{left},{top}V{bottom}H{right}" fill="none" stroke="#526271"/>')

    def value(event):
        return int(event["after"]) / 10**42

    first = [e for e in events if date(e["timestamp"]) <= start][-1]
    count = value(first)
    steps = [f'M{left},{y(count):.2f}']
    for event in events:
        if start < date(event["timestamp"]) <= end and value(event) != count:
            count = value(event)
            steps.append(f'H{x(event["timestamp"]):.2f}V{y(count):.2f}')
    steps.append(f'H{right}')
    elements.append(f'<path d="{"".join(steps)}" fill="none" stroke="#135c73" stroke-width="3"/>')

    if ymin >= 6:
        for boundary in interval.values():
            position = x(boundary)
            elements.append(f'<path d="M{position:.2f},{top}V{bottom}" fill="none" stroke="#17605c" stroke-dasharray="4 4"/>')


elements = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="660" viewBox="0 0 900 660" role="img" aria-labelledby="title desc">',
    '<title id="title">Publication cutoff and webpack 5.94.0 dependency-tree count</title>',
    '<desc id="desc">The upper plot shows release steps from 22 August to 10 September 2024. The lower plot shows the matching interval starting 5 September at 06:48:31.650 UTC and ending just before 6 September at 06:48:39.267 UTC.</desc>',
    '<rect width="900" height="660" fill="#ffffff"/>',
    '<g font-family="sans-serif" font-size="13" fill="#233444">',
    '<text x="76" y="42" font-size="23" font-weight="bold">webpack 5.94.0 tree count by publication cutoff</text>',
    '<text x="76" y="68">Assignments in units of 10⁴²</text>',
    '<rect x="591" y="53" width="20" height="12" fill="#f4dfa0"/>',
    '<text x="619" y="64">Rounds to 6.2 × 10⁴²</text>',
]

plot(76, 92, 754, 203, data["from"], data["through"], 1.8, 7.0, [2, 3, 4, 5, 6, 7], [
    ("2024-08-22T23:59:59+00:00", "22 Aug"), ("2024-08-26T00:00:00+00:00", "26 Aug"),
    ("2024-08-30T00:00:00+00:00", "30 Aug"), ("2024-09-03T00:00:00+00:00", "3 Sep"),
    ("2024-09-07T00:00:00+00:00", "7 Sep"), ("2024-09-10T00:00:00+00:00", "10 Sep"),
])
elements.append('<text x="76" y="375" font-size="17" font-weight="bold">Rounding interval, 5–6 September 2024</text>')
plot(76, 394, 754, 185, "2024-09-05T06:00:00Z", "2024-09-06T09:00:00Z", 6.075, 6.30,
     [6.10, 6.15, 6.20, 6.25, 6.30], [
    ("2024-09-05T06:00:00Z", "5 Sep 06:00"), ("2024-09-05T12:00:00Z", "12:00"),
    ("2024-09-05T18:00:00Z", "18:00"), ("2024-09-06T00:00:00Z", "6 Sep 00:00"),
    ("2024-09-06T06:00:00Z", "06:00"), ("2024-09-06T09:00:00Z", "09:00"),
])
elements.extend(['<text x="453" y="637" text-anchor="middle">Inclusive publication cutoff (UTC)</text>', '</g>', '</svg>'])
print("\n".join(elements))
