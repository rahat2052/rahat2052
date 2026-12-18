#!/usr/bin/env python3
"""Reproducibly generate Lumen's 118-element reference from pinned public data.

Usage:
    python scripts/generate_elements.py                 # download pinned sources and write JSON
    python scripts/generate_elements.py --check         # verify the committed JSON without writing
    python scripts/generate_elements.py --primary-dir /path/Periodic-Table-JSON \
        --oxidation-dir /path/periodic-table             # offline regeneration

Only Python's standard library is required. Source licenses are copied to public/.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
from pathlib import Path
import tarfile
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
PRIMARY_REPO = "Bowserinator/Periodic-Table-JSON"
PRIMARY_PIN = "a4859536499c2cb7ddf2666d8273e4ec98084d0a"
OXIDATION_REPO = "andrejewski/periodic-table"
OXIDATION_PIN = "822077c676491adc28a63b167ceba3d642f83ffd"
# Elements without a CIAAW standard atomic weight. The primary source uses an
# isotope mass number/reference for these, which must not be labelled as a
# standard atomic weight. Th, Pa, and U do have standard atomic weights.
NO_STANDARD_WEIGHT = {43, 61, *range(84, 90), *range(93, 119)}
CATEGORY_NAMES = {
    "diatomic nonmetal": "Reactive nonmetal",
    "polyatomic nonmetal": "Reactive nonmetal",
    "noble gas": "Noble Gas",
    "alkali metal": "Alkali Metal",
    "alkaline earth metal": "Alkaline Earth Metal",
    "transition metal": "Transition Metal",
    "post-transition metal": "Post-Transition Metal",
    "metalloid": "Metalloid",
    "lanthanide": "Lanthanide",
    "actinide": "Actinide",
}


def download_json(repo: str, pin: str, filename: str) -> tuple[dict | list, bytes | None]:
    url = f"https://codeload.github.com/{repo}/tar.gz/{pin}"
    request = urllib.request.Request(url, headers={"User-Agent": "Lumen-element-generator"})
    with urllib.request.urlopen(request, timeout=90) as response:
        archive = response.read()
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar:
        member = next((item for item in tar.getmembers() if item.name.endswith("/" + filename)), None)
        if member is None:
            raise RuntimeError(f"{filename} not found in {repo}@{pin}")
        extracted = tar.extractfile(member)
        if extracted is None:
            raise RuntimeError(f"Could not read {filename}")
        raw = extracted.read()
        license_member = next((item for item in tar.getmembers() if item.name.lower().endswith(("/license", "/license.md", "/license.txt"))), None)
        license_raw = None
        if license_member:
            license_file = tar.extractfile(license_member)
            if license_file:
                license_raw = license_file.read()
    return json.loads(raw), license_raw


def read_sources(primary_dir: Path | None, oxidation_dir: Path | None) -> tuple[list[dict], list[dict], bytes | None, bytes | None]:
    if bool(primary_dir) != bool(oxidation_dir):
        raise ValueError("Supply both --primary-dir and --oxidation-dir, or neither")
    if primary_dir and oxidation_dir:
        primary = json.loads((primary_dir / "PeriodicTableJSON.json").read_text(encoding="utf-8"))["elements"]
        oxidation = json.loads((oxidation_dir / "data.json").read_text(encoding="utf-8"))
        # Explicit license paths avoid accidentally selecting unrelated files.
        primary_license = (primary_dir / "LICENSE.md").read_bytes() if (primary_dir / "LICENSE.md").exists() else (primary_dir / "LICENSE").read_bytes()
        oxidation_license = (oxidation_dir / "LICENSE").read_bytes()
        return primary, oxidation, primary_license, oxidation_license
    primary, primary_license = download_json(PRIMARY_REPO, PRIMARY_PIN, "PeriodicTableJSON.json")
    oxidation, oxidation_license = download_json(OXIDATION_REPO, OXIDATION_PIN, "data.json")
    return primary["elements"], oxidation, primary_license, oxidation_license


def category_name(raw: str) -> str:
    if raw in CATEGORY_NAMES:
        return CATEGORY_NAMES[raw]
    if raw.startswith("unknown,"):
        family = raw.removeprefix("unknown, probably ").removeprefix("unknown, predicted to be ").removeprefix("unknown, predicted ")
        return f"Unknown · predicted {family}"
    raise ValueError(f"Unmapped element category: {raw}")


def oxidation_states(raw: object) -> list[int]:
    if raw is None or raw == "":
        return []
    items = raw if isinstance(raw, list) else str(raw).replace("−", "-").split(",")
    states: list[int] = []
    for item in items:
        if isinstance(item, (int, float)):
            number = float(item)
        else:
            text = str(item).strip().replace("−", "-").replace("+", "")
            if not text:
                continue
            number = float(text)
        if not number.is_integer() or not -8 <= number <= 8:
            raise ValueError(f"Invalid oxidation state: {item!r}")
        states.append(int(number))
    return states


def celsius(kelvin: object) -> float | None:
    return round(float(kelvin) - 273.15, 3) if kelvin is not None else None


def generate(primary: list[dict], oxidation: list[dict]) -> list[dict]:
    primary = sorted((item for item in primary if 1 <= int(item["number"]) <= 118), key=lambda item: item["number"])
    oxidation_by_number = {int(item["atomicNumber"]): item for item in oxidation}
    if [item["number"] for item in primary] != list(range(1, 119)):
        raise ValueError("Primary source must contain each known element 1–118 exactly once")
    if set(oxidation_by_number) != set(range(1, 119)):
        raise ValueError("Oxidation source must contain each known element 1–118 exactly once")

    result = []
    for source in primary:
        number = int(source["number"])
        secondary = oxidation_by_number[number]
        if source["symbol"] != secondary["symbol"]:
            raise ValueError(f"Symbol mismatch at element {number}")
        category = category_name(source["category"])
        caveat = "Superheavy-element physical properties are sparse and may be theoretical predictions; they are not direct measurements unless the linked source states otherwise." if number >= 104 or category.startswith("Unknown") else None
        result.append({
            "number": number,
            "symbol": source["symbol"],
            "name": source["name"],
            "atomicMass": source["atomic_mass"],
            "atomicMassBasis": "isotope-reference" if number in NO_STANDARD_WEIGHT else "standard-weight",
            "electronConfiguration": source.get("electron_configuration"),
            "semanticConfiguration": source.get("electron_configuration_semantic"),
            "group": source.get("group"),
            "period": source["period"],
            "category": category,
            "phase": source.get("phase"),
            "meltingPointC": celsius(source.get("melt")),
            "boilingPointC": celsius(source.get("boil")),
            "density": source.get("density"),
            "densityUnit": source.get("density_unit"),
            "electronegativity": source.get("electronegativity_pauling"),
            "oxidationStates": oxidation_states(secondary.get("oxidationStates")),
            "shells": source.get("shells") or [],
            "summary": source.get("summary"),
            "appearance": source.get("appearance"),
            "discoveredBy": source.get("discovered_by"),
            "source": source.get("source"),
            "block": source.get("block"),
            "xpos": source["xpos"],
            "ypos": source["ypos"],
            "ionizationEnergies": source.get("ionization_energies") or [],
            "electronAffinity": source.get("electron_affinity"),
            "propertyCaveat": caveat,
        })
    validate_structure(result)
    return result


def validate_structure(elements: list[dict]) -> None:
    assert len(elements) == 118
    assert len({item["symbol"] for item in elements}) == 118
    for element in elements:
        number = element["number"]
        if sum(element["shells"]) != number:
            raise ValueError(f"Electron shell total mismatch for {element['symbol']}: {sum(element['shells'])} != {number}")
        if not 1 <= element["xpos"] <= 18 or not 1 <= element["ypos"] <= 10:
            raise ValueError(f"Invalid table position for {element['symbol']}")
        if element["atomicMassBasis"] not in ("standard-weight", "isotope-reference"):
            raise ValueError(f"Invalid atomic-mass basis for {element['symbol']}")
        for field in ("meltingPointC", "boilingPointC", "density", "electronegativity"):
            value = element[field]
            if value is not None and not isinstance(value, (int, float)):
                raise ValueError(f"Invalid {field} for {element['symbol']}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--primary-dir", type=Path)
    parser.add_argument("--oxidation-dir", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / "src" / "data" / "elements.json")
    parser.add_argument("--check", action="store_true", help="Compare generated data with --output; do not write files")
    args = parser.parse_args()
    primary, oxidation, primary_license, oxidation_license = read_sources(args.primary_dir, args.oxidation_dir)
    generated = generate(primary, oxidation)
    serialized = json.dumps(generated, ensure_ascii=False, indent=2) + "\n"
    digest = hashlib.sha256(serialized.encode()).hexdigest()
    if args.check:
        current = json.loads(args.output.read_text(encoding="utf-8"))
        if current != generated:
            raise SystemExit(f"FAIL: {args.output} differs from pinned-source generation")
        print(f"PASS: 118 elements reproduce exactly; SHA-256 {digest}")
        return
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(serialized, encoding="utf-8")
    if primary_license:
        (ROOT / "public" / "periodic-table-data-LICENSE.md").write_bytes(primary_license)
    if oxidation_license:
        (ROOT / "public" / "oxidation-data-LICENSE.txt").write_bytes(oxidation_license)
    print(f"Wrote {len(generated)} elements to {args.output}")
    print(f"SHA-256 {digest}")


if __name__ == "__main__":
    main()
