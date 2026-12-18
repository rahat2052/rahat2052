#!/usr/bin/env python3
"""Cross-check elements.json against pinned secondary sources.

This is a consistency audit, not primary-literature certification. Structural
mismatches fail; numeric/source disagreements are reported as review items.

    python scripts/validate_elements.py
    python scripts/validate_elements.py --primary-dir /path/Periodic-Table-JSON \
      --oxidation-dir /path/periodic-table --mendeleev-wheel /path/mendeleev.whl
    python scripts/validate_elements.py --check

Only Python's standard library is required. The Mendeleev 1.4.0 wheel is
verified against a pinned SHA-256 online and offline; online mode also checks
that PyPI's published digest still matches the pin.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import sqlite3
import urllib.request
import zipfile

from generate_elements import (
    NO_STANDARD_WEIGHT, OXIDATION_PIN, OXIDATION_REPO, PRIMARY_PIN, PRIMARY_REPO,
    ROOT, generate, read_sources, validate_structure,
)

MENDELEEV_VERSION = "1.4.0"
MENDELEEV_SHA256 = "37377a78585c4cb25ca44e24d992be33955f469c5316710c99185f37470e41c5"
EV_TO_KJ_MOL = 96.48533212331002
NAME_ALIASES = {"aluminum": "aluminium"}


def canonical_name(value: str) -> str:
    lowered = value.lower()
    return NAME_ALIASES.get(lowered, lowered)


def load_mendeleev(wheel_path: Path | None) -> tuple[sqlite3.Connection, str, str, str, bytes]:
    if wheel_path:
        raw = wheel_path.read_bytes()
        version = MENDELEEV_VERSION
        url = f"https://pypi.org/project/mendeleev/{MENDELEEV_VERSION}/"
        expected = MENDELEEV_SHA256
    else:
        with urllib.request.urlopen(f"https://pypi.org/pypi/mendeleev/{MENDELEEV_VERSION}/json", timeout=60) as response:
            metadata = json.load(response)
        wheel = next(item for item in metadata["urls"] if item["filename"].endswith(".whl"))
        download_url = wheel["url"]
        url = f"https://pypi.org/project/mendeleev/{MENDELEEV_VERSION}/"
        expected = wheel["digests"]["sha256"]
        if expected != MENDELEEV_SHA256:
            raise ValueError(f"PyPI Mendeleev digest {expected} does not match the pinned SHA-256 {MENDELEEV_SHA256}")
        with urllib.request.urlopen(download_url, timeout=90) as response:
            raw = response.read()
        version = metadata["info"]["version"]
    digest = hashlib.sha256(raw).hexdigest()
    if expected and digest != expected:
        raise ValueError(f"Mendeleev wheel SHA-256 mismatch: {digest} != {expected}")
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        database_raw = archive.read("mendeleev/elements.db")
        license_name = next(name for name in archive.namelist() if name.endswith(".dist-info/licenses/LICENSE"))
        license_raw = archive.read(license_name)
    connection = sqlite3.connect(":memory:")
    connection.deserialize(database_raw)
    connection.row_factory = sqlite3.Row
    return connection, version, url, digest, license_raw


def orbital_counts(configuration: str | None, primary_by_symbol: dict[str, dict]) -> dict[str, int]:
    if not configuration:
        return {}
    text = configuration.replace("*", "").strip()
    result: dict[str, int] = {}
    core = re.match(r"^\[([A-Za-z]{1,2})\]\s*(.*)$", text)
    if core:
        base = primary_by_symbol[core.group(1)].get("electron_configuration")
        result = orbital_counts(base, primary_by_symbol)
        text = core.group(2)
    # Exponents must be adjacent (3d10). In "3d 4s2", 3d has an implicit
    # exponent of one; consuming the following 4 as its exponent is wrong.
    for token in text.replace(".", " ").split():
        match = re.fullmatch(r"(\d+[spdf])(\d+)?", token)
        if not match:
            raise ValueError(f"Cannot parse electron configuration token {token!r} in {configuration!r}")
        orbital = match.group(1)
        result[orbital] = result.get(orbital, 0) + int(match.group(2) or 1)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--primary-dir", type=Path)
    parser.add_argument("--oxidation-dir", type=Path)
    parser.add_argument("--mendeleev-wheel", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / "DATA_VALIDATION.json")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    elements = json.loads((ROOT / "src" / "data" / "elements.json").read_text(encoding="utf-8"))
    primary, oxidation, _, _ = read_sources(args.primary_dir, args.oxidation_dir)
    connection, mendeleev_version, mendeleev_url, wheel_digest, mendeleev_license = load_mendeleev(args.mendeleev_wheel)
    secondary = {int(row["atomic_number"]): dict(row) for row in connection.execute("SELECT * FROM elements")}
    primary_by_number = {int(row["number"]): row for row in primary}
    primary_by_symbol = {row["symbol"]: row for row in primary}
    oxidation_by_number = {int(row["atomicNumber"]): row for row in oxidation}
    failures: list[str] = []
    review: list[dict] = []

    def fail(message: str) -> None:
        failures.append(message)

    def compare(number: int, field: str, current: object, other: object, note: str) -> None:
        review.append({"number": number, "symbol": elements[number - 1]["symbol"], "field": field, "lumen": current, "mendeleev": other, "note": note})

    try:
        validate_structure(elements)
    except (ValueError, AssertionError) as error:
        fail(str(error))
    if len(elements) != 118 or set(secondary) != set(range(1, 119)):
        fail("Both datasets must contain exactly elements 1–118")
    regenerated = generate(primary, oxidation)
    if elements != regenerated:
        fail("Committed JSON differs from pinned primary/oxidation generation")

    configuration_differences = 0
    oxidation_differences = 0
    mass_exact = 0
    for element in elements:
        number = element["number"]
        symbol = element["symbol"]
        other = secondary.get(number)
        old = oxidation_by_number.get(number)
        source = primary_by_number.get(number)
        if not other or not old or not source:
            fail(f"Missing secondary record for element {number}")
            continue
        if symbol != other["symbol"] or symbol != old["symbol"]:
            fail(f"Symbol mismatch for element {number}")
        if canonical_name(element["name"]) != canonical_name(other["name"]):
            fail(f"Name mismatch for {symbol}: {element['name']} / {other['name']}")
        if sum(element["shells"]) != number:
            fail(f"Shell electron total mismatch for {symbol}")
        expected_basis = "isotope-reference" if number in NO_STANDARD_WEIGHT else "standard-weight"
        if element["atomicMassBasis"] != expected_basis:
            fail(f"Atomic-mass basis mismatch for {symbol}")

        other_mass = other["atomic_weight"]
        if other_mass is not None:
            if abs(element["atomicMass"] - other_mass) <= 1e-9:
                mass_exact += 1
            if abs(element["atomicMass"] - other_mass) > 0.01:
                compare(number, "atomicMass", element["atomicMass"], other_mass, "Different atomic-weight/isotope reference editions; do not overwrite automatically.")
        if element["electronegativity"] is not None and other["en_pauling"] is not None and abs(element["electronegativity"] - other["en_pauling"]) > 0.05:
            compare(number, "electronegativityPauling", element["electronegativity"], other["en_pauling"], "Different Pauling-value compilations or evidence status.")
        if element["density"] is not None and other["density"]:
            normalized = element["density"] / 1000 if element["densityUnit"] == "g/L" else element["density"]
            if abs(normalized - other["density"]) / other["density"] > 0.05:
                compare(number, "densityGPerCm3", normalized, other["density"], "Normalized to g/cm³; temperature, pressure, allotrope, and prediction status may differ.")
        if element["electronAffinity"] is not None and other["electron_affinity"] is not None:
            converted = other["electron_affinity"] * EV_TO_KJ_MOL
            if abs(element["electronAffinity"] - converted) > 1.0:
                compare(number, "electronAffinityKJPerMol", element["electronAffinity"], converted, "Mendeleev eV converted to kJ/mol; metastable-ion conventions can differ.")

        lumen_orbitals = orbital_counts(element["semanticConfiguration"] or element["electronConfiguration"], primary_by_symbol)
        other_orbitals = orbital_counts(other["electronic_configuration"], primary_by_symbol)
        if lumen_orbitals != other_orbitals:
            configuration_differences += 1
            compare(number, "orbitalOccupancy", lumen_orbitals, other_orbitals, "Compared independent of orbital writing order; noble-gas cores expanded from the primary source.")
        if other["group_id"] is not None and element["group"] != other["group_id"]:
            compare(number, "group", element["group"], other["group_id"], "Group numbering differs; f-block group conventions require review.")
        if element["period"] != other["period"]:
            fail(f"Period mismatch for {symbol}")

        main_states = {int(row[0]) for row in connection.execute("SELECT oxidation_state FROM oxidationstates WHERE atomic_number=? AND category='main'", (number,))}
        if main_states and set(element["oxidationStates"]) != main_states:
            oxidation_differences += 1
            compare(number, "mainOxidationStateCoverage", element["oxidationStates"], sorted(main_states), "Catalog coverage differs; this is not automatically an incorrect oxidation state.")

        for field, column in (("meltingPointC", "melting_point"), ("boilingPointC", "boiling_point")):
            current = element[field]
            if current is None:
                continue
            rows = connection.execute(f"SELECT {column}, allotrope FROM phasetransitions WHERE atomic_number=? AND {column} IS NOT NULL", (number,)).fetchall()
            if not rows:
                continue
            current_kelvin = current + 273.15
            nearest = min(rows, key=lambda row: abs(row[0] - current_kelvin))
            difference = abs(nearest[0] - current_kelvin)
            if difference > max(2.0, current_kelvin * 0.01):
                compare(number, field + "Kelvin", current_kelvin, nearest[0], f"Nearest Mendeleev transition; allotrope={nearest[1]!r}; conditions/evidence may differ.")

        first_ionization = connection.execute("SELECT ionization_energy, is_theoretical FROM ionizationenergies WHERE atomic_number=? AND ion_charge=0", (number,)).fetchone()
        if element["ionizationEnergies"] and first_ionization and first_ionization[0] is not None:
            converted = first_ionization[0] * EV_TO_KJ_MOL
            if abs(element["ionizationEnergies"][0] - converted) > max(1.0, converted * 0.01):
                compare(number, "firstIonizationEnergyKJPerMol", element["ionizationEnergies"][0], converted, f"Mendeleev eV converted to kJ/mol; theoretical flag={bool(first_ionization[1])}.")

    report = {
        "schemaVersion": 1,
        "status": "fail" if failures else "structural-checks-passed-with-review-items" if review else "structural-checks-passed",
        "scope": "Cross-source consistency audit, not primary-literature certification or Safety Data Sheet validation.",
        "sources": {
            "primary": {"repository": PRIMARY_REPO, "commit": PRIMARY_PIN},
            "oxidation": {"repository": OXIDATION_REPO, "commit": OXIDATION_PIN},
            "mendeleev": {"version": mendeleev_version, "url": mendeleev_url, "wheelSHA256": wheel_digest},
        },
        "summary": {
            "elementCount": len(elements),
            "uniqueSymbolCount": len({item["symbol"] for item in elements}),
            "standardWeightLabels": sum(item["atomicMassBasis"] == "standard-weight" for item in elements),
            "isotopeReferenceLabels": sum(item["atomicMassBasis"] == "isotope-reference" for item in elements),
            "superheavyCaveats": sum(item["propertyCaveat"] is not None for item in elements),
            "exactAtomicMassMatches": mass_exact,
            "orbitalOccupancyDifferences": configuration_differences,
            "oxidationCoverageDifferences": oxidation_differences,
            "failureCount": len(failures),
            "reviewItemCount": len(review),
        },
        "failures": failures,
        "reviewItems": review,
        "editorialMetadata": {
            "usesAndSafety": "Concise editorial summaries in src/data/elementMeta.ts; not independently validated element-by-element and not comprehensive Safety Data Sheets.",
            "curriculum": "The HSC pathway is an educational topic map, not formal NCTB endorsement.",
        },
    }
    if args.check:
        if json.loads(args.output.read_text(encoding="utf-8")) != report:
            fail("DATA_VALIDATION.json is stale; rerun scripts/validate_elements.py")
    else:
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        (ROOT / "public" / "mendeleev-LICENSE.txt").write_bytes(mendeleev_license)
    if failures:
        report["status"] = "fail"
        report["summary"]["failureCount"] = len(failures)
    print(json.dumps(report["summary"], indent=2))
    if failures:
        for message in failures:
            print("FAIL:", message)
        raise SystemExit(1)
    print(f"PASS: structural checks; {len(review)} cross-source review item(s) recorded in {args.output}")


if __name__ == "__main__":
    main()
