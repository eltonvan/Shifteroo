"""Which network a request comes from."""
import ipaddress


def network_of(address):
    """The network an address belongs to: itself for IPv4, the /64 for IPv6.

    One IPv6 connection owns a whole /64 and can use a new address for every request, so
    limits and comparisons by single address would mean nothing there.
    """
    ip = ipaddress.ip_address(address)
    if ip.version == 6 and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return ipaddress.ip_network(f'{ip}/{32 if ip.version == 4 else 64}', strict=False)


def visitor(address) -> str:
    """Name under which attempts of one visitor are counted."""
    try:
        return str(network_of(address))
    except ValueError:
        return address or 'unknown'
