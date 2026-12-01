# Naming: premium creator affiliate network for finance offers

Researched 2026-12-01. Covers high-yield savings, business checking, LLC formation, debt relief and personal loans.

## Read this first: .com and handles were NOT verified

The sandbox's network blocked every domain and handle lookup:

| Method tried | Result |
|---|---|
| `curl https://rdap.verisign.com/com/v1/domain/NAME.com` (Bash) | Blocked. The egress proxy returned HTTP 403 (`connect_rejected`). |
| `https://rdap.org/domain/NAME.com` (another public RDAP endpoint) | Blocked (same proxy refusal). |
| `whois` CLI | Not installed. Raw WHOIS on port 43 fails because outbound DNS doesn't resolve. |
| `https://www.whois.com/whois/...`, `lookup.icann.org`, `dns.google`, `cloudflare-dns.com` | Blocked. |
| The same RDAP URLs and instagram.com through the WebFetch tool | Blocked (`ENOTFOUND`, host not on the session's allowlist). |
| tiktok.com, instagram.com, x.com | Blocked. **Handles not checked.** |
| Web search | Worked. All conflict checks below used it. |

So no name in this file has a confirmed .com status. To unblock it, allow `rdap.verisign.com` (plus `www.tiktok.com`, `www.instagram.com` and `x.com` for handles) in the environment's network settings and rerun the loop below. Or paste the top 10 into a registrar's bulk search, which also shows premium pricing:

```bash
for n in merivant earnora sovira halvora talvera solvera nuvara brevana altivex selvana; do
  printf '%s.com %s\n' "$n" "$(curl -s -o /dev/null -w '%{http_code}' https://rdap.verisign.com/com/v1/domain/$n.com)"
done   # 404 = unregistered, 200 = taken
```

**Price expectation:** if a name comes back 404 (unregistered), it is normally standard price, about $10-20/yr at Namecheap, Porkbun or Cloudflare. Premium status can't be confirmed without a registrar search, so **flag for Karl: check premium status at checkout.** Realistically, many short, sayable seven-letter .com names like these are already held by parkers. If a name comes back 200, expect an aftermarket price of roughly $1.5k-$15k, or pick the next name on the list.

## Method

1. Generated 70 coined names, including the 10 seed ideas. They are built from roots that suggest trust, value and growth: *meri-* (merit), *earn*, *sol-* (solid/solvent), *vant* (vantage), *-ora/-era/-ana* endings (soft, premium).
2. Hard filter on the brief's rules: 3-4 syllables, says the way it's spelled, no hyphens, numbers, odd letters (y for i, x/q gimmicks) or doubled letters.
3. Web search for each survivor as `"Name" company` (plus finance/fintech where useful). Searched 33 names in total. Cut any exact-name company in fintech, finance, affiliate or creator tools, and any name a hair away from a known finance brand (Fidor, Truora, Ascenda, Monex, Venmo, Credora, etc.).
4. Ranked the clean names by meaning fit for a finance-trust brand, ease of saying and spelling, and how clean the search results were.

Note: a web search is a quick screen, not a trademark clearance. Run a USPTO search (classes 35 and 36) on the final pick before buying.

## Top 10

| # | Name | Say it | .com status | Est. price | Handles | Why |
|---|---|---|---|---|---|---|
| 1 | **Merivant** | MAIR-ih-vant (3) | Not checked (RDAP blocked) | $10-20/yr if unregistered; flag premium | Not checked | "Merit + vantage": the most on-message name for a vetted, high-trust network. Search found no company with this exact name (only Merisant sweeteners and Roivant's "-vant" pharma units, all outside finance). |
| 2 | **Earnora** | ur-NOR-uh (3) | Not checked | Same | Not checked | A seed idea. "Earn" is right in it, which fits creators. Zero search results for the exact name, the cleanest of all. |
| 3 | **Sovira** | soh-VEER-uh (3) | Not checked | Same | Not checked | Echoes "sovereign" and "savings". Short and calm. Only a small Latvian firm "Svira" (different spelling) came up. |
| 4 | **Halvora** | hal-VOR-uh (3) | Not checked | Same | Not checked | Solid, grounded sound. No company with this exact name found. |
| 5 | **Solvera** | sol-VAIR-uh (3) | Not checked | Same | Not checked | "Solve / solvent / solid": strong finance meaning. Caution: an Oslo AI building-engineering startup uses the name (not finance). |
| 6 | **Talvera** | tal-VAIR-uh (3) | Not checked | Same | Not checked | Elegant and premium. No exact-name company found. Small risk of being heard as "Talavera" (pottery). |
| 7 | **Nuvara** | noo-VAR-uh (3) | Not checked | Same | Not checked | "New + value". Easy first try. Only a Lithuanian "Nuvora" (different spelling) came up. |
| 8 | **Brevana** | breh-VAH-nuh (3) | Not checked | Same | Not checked | Brisk and modern. No exact-name results. |
| 9 | **Altivex** | AL-tih-vex (3) | Not checked | Same | Not checked | A seed idea: "altitude", reads as tech-forward. No exact-name company found. It sounds techier and less warm than 1-8. |
| 10 | **Selvana** | sel-VAH-nuh (3) | Not checked | Same | Not checked | Soft and premium. No exact match, but Selvane (NY luxury fashion, TM class 18) is close. Fine for finance, but not a perfectly clean name. |

Close alternates if the top names are taken: **Elavant** (a small talent venture studio uses it, so investing-adjacent, use with care), **Teravon** (one pending USPTO filing, class 16 stationery, by a Chinese e-commerce applicant), **Calvera** (Calvera Hydrogen, an unrelated industry) and **Lumivex** (a small "LumivexSoft" software brand).

## The rest: candidates and why they were cut

**Seed ideas**
- Payvanta: crowded with Payvant, Payvantage and Payveda (payments/fintech).
- Auravex: clean in search, but "vex" plus "aura" reads crypto-ish and non-financial. Kept as reserve.
- Affinara: doubled "ff" breaks the rules, and it sits close to Affinity/Affirm.
- Partnyx: two syllables, and a "y" plus "x" spelling that fails the hear-once test.
- Velmora: many active trademark filings and consumer brands (UK fashion, perfume, cosmetics).
- Kyvera: exact-name UK fintech (onboarding and compliance software for financial advisers). Direct conflict.
- Monexa: exact-name billing/payment software (acquired by NetSuite), and close to Monex (brokerage).
- Lumivex: LumivexSoft software brand. Alternate only.
- Altivex and Earnora: kept (#9 and #2).

**Cut after web search (conflict)**
- Corvana: sales analytics firm (acquired by SugarCRM) and an AU AI BI platform.
- Truvora: one letter off Truora, a LatAm identity/fraud fintech.
- Lendova: an exact-name Dallas mortgage company.
- Avelora: an exact-name clothing e-shop, and close to Velora.
- Clarivon: too close to Clarivate (NYSE) and Clarivoy.
- Fidora: near Fidor (German digital bank).
- Ascendra: near Ascenda (loyalty/rewards fintech) and Ascendara.
- Ventora: Ventora GmbH is a Swiss private-equity firm (finance).
- Delvora: Belgian company, plus a delvora.co seller with scam-style reviews.
- Orivant: reads as an anagram of Roivant (large public company).
- Trevona: near Trevena (public pharma).
- Amarent: "rent" sends the wrong signal, and it's crowded with Amarant/Amaren.
- Orelia: several active Belgian Orelia companies.
- Tavora: weak meaning, and near Tavira Financial (UK).

**Cut on rules or obvious clash (no search needed)**
- Venmora (Venmo), Credora (crypto credit ratings), Avantor (public company), Oravel (OYO's legal entity), Pravana (hair-care brand), Evermint (existing fintech/creator brands), Novaris (heavily used), Zenova (heavily used).
- Calverra, Lumerra, Steadwell (doubled letters).
- Yieldra, Abundra (awkward clusters, hard to say first time).
- Fundora (cheap-sounding, and close to Fundera, an SMB-loan marketplace).

**Cut as weaker on fit (pronounceable and unsearched; reserve pool)**
Lumera, Ondara, Velaro, Pelora, Valoren (crowded Valor/Valore/Valorem finance names), Corelia, Marivo, Kelvora, Solmera, Verimont, Alovent, Fenmora, Ravenor, Meridel, Aveno, Paravel, Verovan, Cormera, Valemont, Nobrava, Bravora, Kelvana, Morvela, Arevo, Larivo, Ambrela.

Total screened: about 70 (exact count in the lists above).
