import { Address, BigDecimal, BigInt, Bytes, ethereum } from "@graphprotocol/graph-ts";

const ERC20_TRANSFER_TOPIC = Bytes.fromHexString(
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
);

/**
 * Returns deduped addresses that transferred ERC20 tokens into the Vault in
 * the swap's transaction receipt. Ignores ERC721 Transfer logs (4 topics) and
 * returns an empty array when the receipt is unavailable.
 */
export function extractVaultTokenSenders(
  receipt: ethereum.TransactionReceipt | null,
  vaultAddress: Address
): Array<Bytes> {
  let senders = new Array<Bytes>();
  if (receipt == null) return senders;

  let seen = new Set<string>();
  let logs = receipt.logs;
  for (let i = 0; i < logs.length; i++) {
    let entry = logs[i];
    if (entry.topics.length != 3) continue;
    if (!entry.topics[0].equals(ERC20_TRANSFER_TOPIC)) continue;
    if (entry.topics[1].length != 32 || entry.topics[2].length != 32) continue;
    if (entry.data.length != 32) continue;

    let to = Bytes.fromUint8Array(entry.topics[2].subarray(12));
    if (!to.equals(vaultAddress)) continue;

    let from = Bytes.fromUint8Array(entry.topics[1].subarray(12));
    let key = from.toHexString();
    if (!seen.has(key)) {
      seen.add(key);
      senders.push(from);
    }
  }
  return senders;
}

export class BufferBalances {
  wrappedRaw: BigInt;
  underlyingRaw: BigInt;

  constructor(wrappedRaw: BigInt, underlyingRaw: BigInt) {
    this.wrappedRaw = wrappedRaw;
    this.underlyingRaw = underlyingRaw;
  }
}

/**
 * Vault encodes bufferBalances as:
 * [ 16 bytes wrappedBalance | 16 bytes underlyingBalance ]
 */
export function decodeBufferBalances(bufferBalances: Bytes): BufferBalances {
  let hex = bufferBalances.toHex().slice(2);
  // Pad to 64 hex chars (32 bytes) if needed
  while (hex.length < 64) {
    hex = "0" + hex;
  }
  let wrappedBalance = hex.slice(0, 32);
  let underlyingBalance = hex.slice(32, 64);
  return new BufferBalances(
    hexToBigInt(wrappedBalance),
    hexToBigInt(underlyingBalance)
  );
}

export function hexToBigInt(hex: string): BigInt {
  let hexUpper = hex.toUpperCase();
  let bigInt = BigInt.fromI32(0);
  let power = BigInt.fromI32(1);

  for (let i = hex.length - 1; i >= 0; i--) {
    let char = hexUpper.charCodeAt(i);
    let value = 0;

    if (char >= 48 && char <= 57) {
      value = char - 48;
    } else if (char >= 65 && char <= 70) {
      value = char - 55;
    }

    bigInt = bigInt.plus(BigInt.fromI32(value).times(power));
    power = power.times(BigInt.fromI32(16));
  }

  return bigInt;
}

export function tokenToDecimal(amount: BigInt, decimals: i32): BigDecimal {
  let scale = BigInt.fromI32(10)
    .pow(decimals as u8)
    .toBigDecimal();
  return amount.toBigDecimal().div(scale);
}

export function scaleDown(num: BigInt, decimals: i32): BigDecimal {
  return num.divDecimal(BigInt.fromI32(10).pow(u8(decimals)).toBigDecimal());
}

export function scaleUp(num: BigDecimal, decimals: i32): BigInt {
  return BigInt.fromString(
    num
      .truncate(decimals)
      .times(BigInt.fromI32(10).pow(u8(decimals)).toBigDecimal())
      .toString()
  );
}
