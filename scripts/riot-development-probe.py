#!/usr/bin/env python3
"""Private read-only Riot development probe; Python 3.9+, no dependencies."""
import argparse
import getpass
import json
import re
import sys
import urllib.error
import urllib.request
import warnings

REGIONS = ('eu', 'na', 'ap', 'kr', 'br', 'latam')
ROUTES = (
    ('VAL-CONTENT-V1', '/val/content/v1/contents?locale=fr-FR'),
    ('VAL-STATUS-V1', '/val/status/v1/platform-data'),
)
MAX_BYTES = 8 * 1024 * 1024

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def summarize(name, payload):
    if not isinstance(payload, dict):
        raise ValueError('JSON inattendu')
    if name == 'VAL-CONTENT-V1':
        fields = ('characters', 'maps', 'equips', 'acts')
        if not all(isinstance(payload.get(k), list) for k in fields):
            raise ValueError('Format du catalogue inattendu')
        return ', '.join(f'{label}: {len(payload[k])}' for label, k in zip(
            ('agents', 'cartes', 'équipements', 'actes'), fields))
    if not all(isinstance(payload.get(k), list) for k in ('maintenances', 'incidents')):
        raise ValueError('Format du statut inattendu')
    return f"maintenances: {len(payload['maintenances'])}, incidents: {len(payload['incidents'])}"

def probe(key, region='eu', opener=None):
    if region not in REGIONS or not re.fullmatch(r'RGAPI-[A-Za-z0-9-]{10,100}', key):
        raise ValueError('Clé ou région invalide')
    if opener is None:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    results = []
    for name, path in ROUTES:
        req = urllib.request.Request(f'https://{region}.api.riotgames.com{path}',
                                     headers={'X-Riot-Token': key, 'Accept': 'application/json'},
                                     method='GET')
        try:
            with opener.open(req, timeout=12) as res:
                code = res.status
                raw = res.read(MAX_BYTES + 1)
                if len(raw) > MAX_BYTES:
                    raise ValueError('Réponse trop volumineuse')
                detail = summarize(name, json.loads(raw)) if code == 200 else 'Réponse non exploitable'
                results.append((name, code, detail))
        except urllib.error.HTTPError as exc:
            code = exc.code
            msg = {401: 'Authentification refusée', 403: 'Clé expirée, invalide ou accès non autorisé',
                   429: 'Quota atteint; arrêt des tests', 404: 'Route introuvable'}.get(code, 'Requête refusée')
            results.append((name, code, msg))
            exc.close()
            if code == 429:
                break
        except (urllib.error.URLError, TimeoutError, OSError):
            results.append((name, None, 'Connexion impossible ou délai dépassé'))
            break
        except (ValueError, UnicodeError):
            results.append((name, None, 'Réponse JSON non conforme'))
    return results

def main():
    parser = argparse.ArgumentParser(description='Diagnostic Riot privé, sans stockage de la clé.')
    parser.add_argument('--region', choices=REGIONS, default='eu')
    args = parser.parse_args()
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', getpass.GetPassWarning)
            key = getpass.getpass('Clé Riot de développement (saisie masquée) : ').strip()
        rows = probe(key, args.region)
    except (ValueError, EOFError, KeyboardInterrupt, getpass.GetPassWarning):
        print('Diagnostic annulé ou saisie sécurisée indisponible.', file=sys.stderr)
        return 2
    finally:
        key = None
    for name, code, detail in rows:
        print(f'{name} | HTTP {code if code is not None else "—"} | {detail}')
    print('Aucune donnée de joueur récupérée. Aucun test RSO ni historique de parties.')
    return 0 if len(rows) == len(ROUTES) and all(code == 200 for _, code, _ in rows) else 1

if __name__ == '__main__':
    sys.exit(main())
