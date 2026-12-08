#!/usr/bin/env python3
"""
build_cc_package.py
Packages any CyberArk Connection Component XML (CC-*.xml) into a valid ZIP archive
ready for import via CyberArk PVWA UI or POST /PasswordVault/API/ConnectionComponents/Import/.

Usage:
    python3 scripts/build_cc_package.py connectors/01-vmware-vcenter/cyberark/CC-PSM-vCenterWeb.xml
    python3 scripts/build_cc_package.py --all --out-dir dist/packages
"""

from __future__ import annotations

import argparse
import pathlib
import sys
import xml.etree.ElementTree as ET
import zipfile


def validate_cc_xml(xml_path: pathlib.Path) -> str:
    """Validate basic ConnectionComponent XML structure and return its Id."""
    try:
        tree = ET.parse(xml_path)
    except ET.ParseError as exc:
        raise ValueError(f"Invalid XML in {xml_path}: {exc}") from exc

    root = tree.getroot()
    if root.tag != "ConnectionComponent":
        raise ValueError(f"Expected root tag <ConnectionComponent>, got <{root.tag}> in {xml_path}")

    cc_id = root.attrib.get("Id")
    if not cc_id:
        raise ValueError(f"Missing Id attribute on <ConnectionComponent> in {xml_path}")

    target_settings = root.find("TargetSettings")
    if target_settings is None:
        raise ValueError(f"Missing <TargetSettings> in {xml_path}")

    invoke_type = target_settings.attrib.get("ClientInvokeType", "")
    protocol = target_settings.attrib.get("Protocol", "")
    if not protocol:
        raise ValueError(f"Missing Protocol attribute on <TargetSettings> in {xml_path}")

    if invoke_type == "WebForm":
        web_form = target_settings.find("WebFormSettings")
        if web_form is None:
            raise ValueError(f"Missing <WebFormSettings> for WebForm connector in {xml_path}")
        for attr in ("LogonURL", "WebFormFields"):
            if not web_form.attrib.get(attr):
                raise ValueError(f"Missing or empty {attr} attribute on <WebFormSettings> in {xml_path}")

    return cc_id


def build_zip(xml_path: pathlib.Path, out_dir: pathlib.Path) -> pathlib.Path:
    """Create a CyberArk Connector Import ZIP containing CC-<Id>.xml at the root."""
    cc_id = validate_cc_xml(xml_path)
    out_dir.mkdir(parents=True, exist_ok=True)
    zip_path = out_dir / f"{cc_id}.zip"
    arcname = f"CC-{cc_id}.xml"

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(xml_path, arcname=arcname)

    return zip_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Build CyberArk Connection Component ZIP packages.")
    parser.add_argument("xml_files", nargs="*", type=pathlib.Path, help="Path(s) to CC-*.xml files")
    parser.add_argument("--all", action="store_true", help="Package all CC-*.xml files under connectors/")
    parser.add_argument(
        "--out-dir",
        type=pathlib.Path,
        default=pathlib.Path("dist/packages"),
        help="Output directory for generated ZIP files (default: dist/packages)",
    )
    args = parser.parse_args()

    files = list(args.xml_files)
    if args.all:
        repo_root = pathlib.Path(__file__).resolve().parent.parent
        files.extend(sorted((repo_root / "connectors").glob("*/cyberark/CC-*.xml")))

    if not files:
        parser.error("Provide at least one CC-*.xml path or pass --all")

    for xml_file in files:
        zip_path = build_zip(xml_file, args.out_dir)
        print(f"[OK] Built {zip_path} (from {xml_file})")

    return 0


if __name__ == "__main__":
    sys.exit(main())
