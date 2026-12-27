#!/usr/bin/env python3
"""Minimal local HTTP server for the built multi-file dist/ folder (avoids file:// CORS)."""
import argparse
import functools
import http.server
import os
import socketserver


def main():
    parser = argparse.ArgumentParser(description="Serve PoE2 Build Atlas dist/ over HTTP.")
    parser.add_argument("--port", type=int, default=4173)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--dir", default=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "dist"))
    args = parser.parse_args()

    if not os.path.isdir(args.dir):
        raise SystemExit(f"dist directory not found: {args.dir}. Run 'npm run build' first.")

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=args.dir)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer((args.host, args.port), handler) as httpd:
        print(f"PoE2 Build Atlas serving {args.dir} at http://{args.host}:{args.port}/")
        print("Press Ctrl+C to stop.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
