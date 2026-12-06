#!/usr/bin/env python3
"""Replay official OTS operation paths and compare them with two public mainnet headers."""
from __future__ import annotations
import argparse, datetime as dt, hashlib, json, re, urllib.request
from pathlib import Path

APIS = {"blockstream": "https://blockstream.info/api", "mempool": "https://mempool.space/api"}

def get_text(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": "ASTON-Hito6-audit/1.0"})
    with urllib.request.urlopen(request, timeout=25) as response:
        return response.read().decode("ascii").strip()

def get_json(url: str):
    return json.loads(get_text(url))

def sha256d(data: bytes) -> bytes:
    return hashlib.sha256(hashlib.sha256(data).digest()).digest()

def decode_target(bits: int) -> int:
    exponent, mantissa = bits >> 24, bits & 0x007fffff
    if bits & 0x00800000 or mantissa == 0 or exponent < 3 or exponent > 32:
        raise ValueError("invalid compact target")
    return mantissa << (8 * (exponent - 3))

def parse_and_replay(info_path: Path, payload_path: Path):
    info = info_path.read_text(encoding="utf-8")
    digest_match = re.search(r"^File sha256 hash: ([0-9a-f]{64})$", info, re.M)
    height_match = re.search(r"verify BitcoinBlockHeaderAttestation\((\d+)\)", info)
    if not digest_match or not height_match:
        raise ValueError("missing complete Bitcoin attestation in " + str(info_path))
    digest = digest_match.group(1)
    if hashlib.sha256(payload_path.read_bytes()).hexdigest() != digest:
        raise ValueError("payload digest does not match proof: " + str(payload_path))
    current = bytes.fromhex(digest)
    operations = []
    for raw in info.splitlines():
        line = raw.strip()
        if (
            not line
            or line.startswith("#")
            or line.startswith("File sha256 hash: ")
            or line == "Timestamp:"
        ):
            continue
        if line == "ripemd160":
            current = hashlib.new("ripemd160", current).digest()
            operations.append(("ripemd160", None))
        elif line == "sha256":
            current = hashlib.sha256(current).digest()
            operations.append(("sha256", None))
        elif line.startswith("prepend "):
            value = bytes.fromhex(line.split(" ", 1)[1])
            current = value + current
            operations.append(("prepend", value))
        elif line.startswith("append "):
            value = bytes.fromhex(line.split(" ", 1)[1])
            current = current + value
            operations.append(("append", value))
        elif line.startswith("verify BitcoinBlockHeaderAttestation("):
            pass
        elif line.startswith("->") or line.startswith("sha256 == "):
            raise ValueError("branched/unexpected OTS info output requires parser review: " + line)
        else:
            raise ValueError("unrecognized OTS operation: " + line)
    proof_merkle_display = current[::-1].hex()
    mutated = list(operations)
    for index, (kind, value) in enumerate(mutated):
        if kind in ("prepend", "append") and value:
            mutated[index] = (kind, bytes([value[0] ^ 1]) + value[1:])
            break
    else:
        raise ValueError("no mutable OTS operation available")
    changed = bytes.fromhex(digest)
    for kind, value in mutated:
        if kind == "ripemd160":
            changed = hashlib.new("ripemd160", changed).digest()
        elif kind == "sha256":
            changed = hashlib.sha256(changed).digest()
        elif kind == "prepend":
            changed = value + changed
        elif kind == "append":
            changed = changed + value
    altered_display = changed[::-1].hex()
    return {
        "payload_sha256": digest,
        "block_height": int(height_match.group(1)),
        "proof_merkle_root": proof_merkle_display,
        "altered_proof_merkle_root": altered_display,
        "altered_proof_rejected_by_merkle_comparison": altered_display != proof_merkle_display,
        "operation_count": len(operations),
    }

def inspect_provider(name: str, base: str, height: int):
    block_hash = get_text(base + "/block-height/" + str(height))
    header_hex = get_text(base + "/block/" + block_hash + "/header")
    header = bytes.fromhex(header_hex)
    if len(header) != 80:
        raise ValueError(name + ": expected 80-byte block header")
    calculated_hash = sha256d(header)[::-1].hex()
    merkle_root = header[36:68][::-1].hex()
    timestamp = int.from_bytes(header[68:72], "little")
    bits = int.from_bytes(header[72:76], "little")
    if int.from_bytes(sha256d(header), "little") > decode_target(bits):
        raise ValueError(name + ": proof of work does not meet nBits target")
    if calculated_hash != block_hash:
        raise ValueError(name + ": block hash mismatch")
    status = get_json(base + "/block/" + block_hash + "/status")
    tip = int(get_text(base + "/blocks/tip/height"))
    if status.get("in_best_chain") is not True or tip < height:
        raise ValueError(name + ": block not confirmed in provider best chain")
    return {
        "provider": name, "block_hash": block_hash, "header_hex": header_hex,
        "merkle_root": merkle_root, "timestamp_unix": timestamp,
        "block_time_utc": dt.datetime.fromtimestamp(timestamp, dt.timezone.utc).isoformat(),
        "nBits": format(bits, "08x"), "proof_of_work_valid": True,
        "in_best_chain": True, "tip_height": tip, "confirmations": tip - height + 1,
    }

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--results-dir", type=Path, required=True)
    parser.add_argument("--client-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    examples = args.client_dir / "examples"
    evidence = {
        "verification_mode": "public_header_cross_check_not_full_node_validation",
        "checked_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "providers": list(APIS), "vectors": [],
        "limitations": [
            "Public explorers are data sources, not independently validating Bitcoin Core nodes.",
            "This check replays OTS commitment operations and validates header hash and proof of work.",
            "Active-chain membership and tip are cross-checked through each explorer.",
            "Full chain consensus, ancestor validation, accumulated chainwork and independent checkpoint authentication remain Hito 7.",
        ],
    }
    for proof_name, payload_name in [("hello-world.txt.ots", "hello-world.txt"), ("empty.ots", None)]:
        payload = examples / payload_name if payload_name else examples / "empty"
        if payload_name is None:
            payload.write_bytes(b"")
        try:
            proof = parse_and_replay(args.results_dir / (proof_name + ".info.txt"), payload)
            height = proof["block_height"]
            providers = [inspect_provider(name, base, height) for name, base in APIS.items()]
            if providers[0]["block_hash"] != providers[1]["block_hash"]:
                raise ValueError("explorers disagree on block hash at height " + str(height))
            if providers[0]["header_hex"] != providers[1]["header_hex"]:
                raise ValueError("explorers disagree on raw header at height " + str(height))
            for result in providers:
                if result["merkle_root"] != proof["proof_merkle_root"]:
                    raise ValueError(result["provider"] + ": OTS Merkle root/header mismatch")
            evidence["vectors"].append({
                "proof_file": proof_name, **proof, "block_hash": providers[0]["block_hash"],
                "block_height": height, "providers": providers,
                "independent_header_match": True,
                "negative_altered_operation_rejected": proof["altered_proof_rejected_by_merkle_comparison"],
            })
        finally:
            if payload_name is None and payload.exists():
                payload.unlink()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(evidence, indent=2))
    if len(evidence["vectors"]) != 2 or not all(
        item["independent_header_match"] and item["negative_altered_operation_rejected"]
        for item in evidence["vectors"]
    ):
        raise SystemExit("public header check did not pass for both complete vectors")

if __name__ == "__main__":
    main()
