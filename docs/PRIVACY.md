# Privacy and data handling

Initial dashboard is static and sends no router data to a server. Demo rows are illustrative.

Future local-agent features keep PCAP, device history, DNS logs and traffic history local unless explicitly exported. Any relay must be temporary, bounded, encrypted, authenticated and expire automatically. Router credentials must never be stored in Cloudflare Pages or D1.

Users must be able to stop monitoring, delete local data, configure retention and export selected files. Packet capture requires explicit consent, a visible session timer, storage cap and stop control.
