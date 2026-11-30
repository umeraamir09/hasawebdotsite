import { describe, expect, it } from "vitest";
import { isPublicAddress, publicHttpsUrl } from "./public-address";

describe("isPublicAddress", () => {
  it.each([
    "93.184.216.34",
    "8.8.8.8",
    "1.1.1.1",
    "172.15.255.255",
    "172.32.0.1",
    "100.63.255.255",
    "100.128.0.1",
    "2606:4700:4700::1111",
    "2001:4860:4860::8888",
    "[2606:4700::6810:84e5]",
  ])("allows %s", (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    ["this network", "0.0.0.0"],
    ["private 10/8", "10.0.0.1"],
    ["loopback", "127.0.0.1"],
    ["loopback high", "127.255.255.254"],
    ["carrier-grade NAT", "100.64.0.1"],
    ["carrier-grade NAT end", "100.127.255.255"],
    ["link-local", "169.254.169.254"],
    ["private 172.16/12", "172.16.0.1"],
    ["private 172.16/12 end", "172.31.255.255"],
    ["private 192.168/16", "192.168.1.1"],
    ["IETF protocol", "192.0.0.1"],
    ["TEST-NET-1", "192.0.2.1"],
    ["6to4 relay", "192.88.99.1"],
    ["benchmarking", "198.18.0.1"],
    ["benchmarking end", "198.19.255.255"],
    ["TEST-NET-2", "198.51.100.1"],
    ["TEST-NET-3", "203.0.113.1"],
    ["multicast", "224.0.0.1"],
    ["reserved", "240.0.0.1"],
    ["broadcast", "255.255.255.255"],
    ["unspecified IPv6", "::"],
    ["loopback IPv6", "::1"],
    ["link-local IPv6", "fe80::1"],
    ["link-local IPv6 with zone", "fe80::1%eth0"],
    ["unique local IPv6", "fd00::1"],
    ["unique local IPv6 fc", "fc00::1"],
    ["multicast IPv6", "ff02::1"],
    ["documentation IPv6", "2001:db8::1"],
    ["Teredo", "2001:0:4136:e378:8000:63bf:3fff:fdd2"],
    ["6to4", "2002:c000:204::1"],
    ["IPv4-mapped loopback", "::ffff:127.0.0.1"],
    ["IPv4-mapped metadata", "::ffff:a9fe:a9fe"],
    ["IPv4-mapped private", "::ffff:10.1.2.3"],
    ["NAT64", "64:ff9b::7f00:1"],
    ["IPv4-compatible", "::7f00:1"],
    ["not an address", "example.com"],
    ["octal-looking IPv4", "0177.0.0.1"],
    ["short IPv4", "127.1"],
    ["too many groups", "1:2:3:4:5:6:7:8:9"],
    ["empty", ""],
  ])("refuses %s (%s)", (_name, address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it("allows an IPv4-mapped address only when the IPv4 address is public", () => {
    expect(isPublicAddress("::ffff:8.8.8.8")).toBe(true);
    expect(isPublicAddress("::ffff:192.168.0.1")).toBe(false);
  });
});

describe("publicHttpsUrl", () => {
  it("accepts a plain https URL", () => {
    expect(publicHttpsUrl("https://example.com/path")?.href).toBe(
      "https://example.com/path",
    );
    expect(publicHttpsUrl("/favicon.ico", "https://example.com/a")?.href).toBe(
      "https://example.com/favicon.ico",
    );
  });

  it.each([
    "http://example.com",
    "ftp://example.com",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "https://user:pass@example.com",
    "https://example.com:8443",
    "https://localhost",
    "https://app.localhost",
    "https://printer.local",
    "https://db.internal",
    "https://intranet",
    "https://127.0.0.1",
    "https://2130706433",
    "https://0x7f.1",
    "https://[::1]",
    "https://[2606:4700::1111]",
    "https://8.8.8.8",
    "not a url",
  ])("refuses %s", (value) => {
    expect(publicHttpsUrl(value)).toBeNull();
  });

  it("refuses a relative reference that leaves https", () => {
    expect(publicHttpsUrl("//evil.test/x", "http://example.com")).toBeNull();
    expect(
      publicHttpsUrl("http://evil.test/x", "https://example.com"),
    ).toBeNull();
  });
});
