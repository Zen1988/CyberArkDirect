#!/usr/bin/env python3
"""
deploy_cyberark_direct.py
End-to-end CyberArk PVWA REST API deployment script for CyberArkDirect connectors.

What it does:
  1. Validates and packages the Connection Component XML (CC-*.xml) into a ZIP in memory.
  2. Authenticates to CyberArk PVWA REST API (/PasswordVault/API/Auth/<Type>/Logon).
  3. Imports the Connection Component via POST /PasswordVault/API/ConnectionComponents/Import/.
  4. Optionally links and enables the Connection Component on a Target Platform.
  5. Optionally onboards a sample Vault account (with Address or RemoteMachines dropdown).
  6. Cleanly logs off (/PasswordVault/API/Auth/Logoff).

Example:
  python3 scripts/deploy_cyberark_direct.py \
      --pvwa-url https://pvwa.corp.local \
      --username administrator \
      --xml connectors/01-vmware-vcenter/cyberark/CC-PSM-vCenterWeb.xml \
      --platform-id VMware-vCenter-Web \
      --account-json connectors/01-vmware-vcenter/cyberark/account-sample.json \
      --target-address vcenter-prod-01.corp.local
"""

from __future__ import annotations

import argparse
import base64
import getpass
import io
import json
import pathlib
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from typing import Any

from build_cc_package import validate_cc_xml


class CyberArkClient:
    def __init__(self, pvwa_url: str, verify_ssl: bool = True) -> None:
        self.base_url = pvwa_url.rstrip("/")
        self.token: str | None = None
        self.ssl_ctx = ssl.create_default_context()
        if not verify_ssl:
            self.ssl_ctx.check_hostname = False
            self.ssl_ctx.verify_mode = ssl.CERT_NONE

    def _request(self, method: str, path: str, payload: dict[str, Any] | None = None) -> Any:
        url = f"{self.base_url}{path}"
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.token:
            headers["Authorization"] = self.token

        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, context=self.ssl_ctx, timeout=30) as resp:
                raw = resp.read().decode("utf-8").strip()
                if not raw:
                    return None
                return json.loads(raw)
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"HTTP {exc.code} on {method} {path}: {body}") from exc

    def logon(self, username: str, password: str, auth_type: str = "CyberArk") -> None:
        token = self._request(
            "POST",
            f"/PasswordVault/API/Auth/{auth_type}/Logon",
            {"username": username, "password": password, "concurrentSession": True},
        )
        if not isinstance(token, str) or not token:
            raise RuntimeError("Authentication succeeded but returned an empty token.")
        self.token = token

    def logoff(self) -> None:
        if self.token:
            try:
                self._request("POST", "/PasswordVault/API/Auth/Logoff", {})
            finally:
                self.token = None

    def import_connection_component(self, xml_path: pathlib.Path) -> dict[str, Any]:
        cc_id = validate_cc_xml(xml_path)
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.write(xml_path, arcname=f"CC-{cc_id}.xml")
        b64_zip = base64.b64encode(buf.getvalue()).decode("ascii")
        return self._request(
            "POST",
            "/PasswordVault/API/ConnectionComponents/Import/",
            {"ImportFile": b64_zip},
        )

    def link_cc_to_platform(self, platform_id: str, cc_id: str) -> dict[str, Any]:
        encoded = urllib.parse.quote(platform_id, safe="")
        platforms = self._request("GET", f"/PasswordVault/API/Platforms/Targets?search={encoded}")
        matches = [p for p in platforms.get("Platforms", []) if p.get("PlatformID") == platform_id]
        if not matches:
            raise RuntimeError(f"Target platform '{platform_id}' was not found in PVWA.")

        numeric_id = matches[0]["ID"]
        psm_policy = self._request(
            "GET", f"/PasswordVault/API/Platforms/Targets/{numeric_id}/PrivilegedSessionManagement/"
        )

        # Ensure PSM is enabled and connector ID is attached
        components = psm_policy.setdefault("PSMConnectors", [])
        existing = next((c for c in components if c.get("PSMConnectorID") == cc_id), None)
        if existing:
            existing["Enabled"] = True
        else:
            components.append({"PSMConnectorID": cc_id, "Enabled": True})

        return self._request(
            "PUT",
            f"/PasswordVault/API/Platforms/Targets/{numeric_id}/PrivilegedSessionManagement/",
            psm_policy,
        )

    def add_account(self, account_payload: dict[str, Any]) -> dict[str, Any]:
        return self._request("POST", "/PasswordVault/API/Accounts/", account_payload)


def main() -> int:
    parser = argparse.ArgumentParser(description="Deploy CyberArkDirect connector via PVWA REST API.")
    parser.add_argument("--pvwa-url", required=True, help="PVWA base URL, e.g. https://pvwa.corp.local")
    parser.add_argument("--username", required=True, help="CyberArk Vault Admin username")
    parser.add_argument("--auth-type", default="CyberArk", choices=["CyberArk", "LDAP", "RADIUS", "Windows"])
    parser.add_argument("--xml", required=True, type=pathlib.Path, help="Path to CC-*.xml file")
    parser.add_argument("--platform-id", help="Optional Target Platform ID to attach the Connection Component to")
    parser.add_argument("--account-json", type=pathlib.Path, help="Optional sample account JSON to onboard")
    parser.add_argument("--safe-name", help="Override safeName in account JSON")
    parser.add_argument("--target-address", help="Override address in account JSON (e.g. vcenter-prod-01.corp.local)")
    parser.add_argument("--remote-machines", help="Override semicolon-separated remoteMachines list")
    parser.add_argument("--account-username", help="Override target account userName in account JSON")
    parser.add_argument("--insecure", action="store_true", help="Skip TLS certificate verification (lab only)")
    parser.add_argument("--dry-run", action="store_true", help="Validate XML & print API actions without connecting")
    args = parser.parse_args()

    cc_id = validate_cc_xml(args.xml)
    print(f"[INFO] Validated Connection Component XML: {cc_id} ({args.xml})")

    account_payload: dict[str, Any] | None = None
    if args.account_json:
        account_payload = json.loads(args.account_json.read_text(encoding="utf-8"))
        if args.safe_name:
            account_payload["safeName"] = args.safe_name
        if args.platform_id:
            account_payload["platformId"] = args.platform_id
        if args.target_address:
            account_payload["address"] = args.target_address
        if args.account_username:
            account_payload["userName"] = args.account_username
        if args.remote_machines:
            account_payload.setdefault("remoteMachinesAccess", {})["remoteMachines"] = args.remote_machines
            account_payload["remoteMachinesAccess"]["accessRestrictedToRemoteMachines"] = True

    if args.dry_run:
        print(f"[DRY-RUN] Would POST {args.pvwa_url.rstrip('/')}/PasswordVault/API/ConnectionComponents/Import/ for {cc_id}")
        if args.platform_id:
            print(f"[DRY-RUN] Would attach {cc_id} to platform '{args.platform_id}'")
        if account_payload:
            redacted = {k: ("***" if k == "secret" else v) for k, v in account_payload.items()}
            print(f"[DRY-RUN] Would POST /PasswordVault/API/Accounts/ with:\n{json.dumps(redacted, indent=2)}")
        return 0

    pvwa_password = getpass.getpass(f"CyberArk PVWA password for {args.username}: ")
    if account_payload and account_payload.get("secret") in (None, "", "REPLACE_WITH_INITIAL_PASSWORD_THEN_ROTATE_VIA_CPM"):
        account_payload["secret"] = getpass.getpass(
            f"Initial target password for vaulted account '{account_payload.get('userName')}': "
        )

    client = CyberArkClient(args.pvwa_url, verify_ssl=not args.insecure)
    try:
        client.logon(args.username, pvwa_password, auth_type=args.auth_type)
        print("[OK] Authenticated to CyberArk PVWA.")

        imp = client.import_connection_component(args.xml)
        print(f"[OK] Imported Connection Component: {imp}")

        if args.platform_id:
            client.link_cc_to_platform(args.platform_id, cc_id)
            print(f"[OK] Linked and enabled '{cc_id}' on Platform '{args.platform_id}'.")

        if account_payload:
            created = client.add_account(account_payload)
            print(f"[OK] Created Vault account ID={created.get('id')} in Safe '{created.get('safeName')}'.")
    finally:
        client.logoff()
        print("[OK] Logged off from CyberArk PVWA.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
