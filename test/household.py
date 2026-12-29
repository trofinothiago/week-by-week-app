#!/usr/bin/env python3
"""An invented household for the kit, so the app can be tested where our real data never goes (GitHub: the repository is public).
Every name and amount here is made up. Eight weeks of history ending at --now are played forward, so each money check adds up.

usage: python3 test/household.py OUT_DIR --now 2027-03-12T18:00
"""
import argparse, datetime as dt, json, os, shutil

ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--now', required=True); A = ap.parse_args()
NOW = dt.datetime.fromisoformat(A.now); TODAY = NOW.date(); D = dt.timedelta
Z = lambda d, h=12, m=0: f'{d.isoformat()}T{h:02d}:{m:02d}:00.000Z'
mon = lambda d: d - D(days=d.weekday())
def month(d, n=1):
    y, m = divmod(d.year * 12 + d.month - 1 + n, 12); last = (dt.date(y + (m == 11), (m + 1) % 12 + 1, 1) - D(days=1)).day
    return dt.date(y, m + 1, min(d.day, last))
START = mon(TODAY) - D(days=56)                       # the first Monday the system knows
S = {k: {} for k in ('config', 'bills', 'spending', 'cardlog', 'weeks', 'checks', 'moves', 'wise', 'loans', 'klarna', 'wishlist', 'assets', 'compare', 'answers', 'prep', 'years', 'brazil', 'changelog')}
def hist(i, d, kind, text, **x): S['changelog'][i] = {'at': Z(d), 'date': d.isoformat(), 'kind': kind, 'text': text, **x}

# ---- the bills (id, name, amount, day, category; every one leaves on its day, weekends too, so the history is simple) ----
MONTHLY = [('home', 'Home loan', 520, 2, 'Housing', 'bills'), ('cover', 'Home cover', 18, 12, 'Insurance', 'bills'), ('net', 'Broadband', 40, 16, 'Phone & internet', 'bills'),
           ('phones', 'Two phones', 30, 20, 'Phone & internet', 'bills'), ('films', 'Film club', 11, 9, 'TV & streaming', 'bills'), ('songs', 'Song club', 12, 24, 'TV & streaming', 'bills'), ('store', 'Photo storage', 3, 6, 'Apps & cloud', 'bills')]
out = []                                              # every payment so far: (day, account, amount)
def bill(i, **x): S['bills'][i] = {'kind': 'debit', 'active': True, 'vault': False, 'variable': False, 'catBy': 'chosen', 'note': '', 'history': [], 'charge': 'any', 'createdAt': Z(START), 'updatedAt': Z(START), **x}
paid = lambda d, a, n: {'date': d.isoformat(), 'due': d.isoformat(), 'amount': a, 'planned': a, 'at': Z(d, 13)}
for i, nm, amt, day, cat, acc in MONTHLY:
    h, d = [], dt.date(START.year, START.month, day)
    while d < TODAY:
        if d >= START: h.append(paid(d, amt, nm)); out.append((d, acc, amt))
        d = month(d)
    bill(i, name=nm, amount=amt, freq='monthly', dueDay=day, account=acc, cat=cat, history=h)
first = month(START.replace(day=8), 0); L = [month(first, k) for k in range(12)]
h = [paid(d, 45, '') for d in L if START <= d < TODAY]; out += [(d, 'bills', 45) for d in L if START <= d < TODAY]
bill('block', name='Building fees', amount=45, freq='instal', cycles=[{'total': 540, 'n': 12, 'first': first.isoformat()}], anchor=first.isoformat(), renews=True, manual=True, account='bills', cat='Housing', history=h)
for i, nm, amt, wk, cat, acc in [('psychologist', 'Psychologist', 100, 5, 'Health', 'nubank'), ('locks', 'Door locks', 36, 20, 'Home & security', 'bills'), ('tax', 'Home tax', 90, 11, 'Housing', 'joint'), ('cardfee', 'Card fee', 30, 30, 'Other', 'card')]:
    bill(i, name=nm, amount=amt, freq='bimonthly' if i == 'psychologist' else 'annual', anchor=(TODAY + D(days=wk * 7)).isoformat(), account=acc, cat=cat, vault=True, saved=0)
# electricity: two real bills, the third being read now
e2 = mon(TODAY) - D(days=24); e1 = e2 - D(days=61); e0 = e1 - D(days=61)
ebill = lambda a, b, t: {'from': a.isoformat(), 'to': b.isoformat(), 'days': (b - a).days, 'day': 210, 'night': 90, 'peak': 50, 'total': t, 'billDate': (b + D(days=1)).isoformat(), 'takeOn': (b + D(days=10)).isoformat(), 'paid': (b + D(days=10)).isoformat()}
TARIFF = {'supplier': 'Energia', 'standing': .6, 'day': .36, 'night': .2, 'peak': .42, 'discount': 15, 'pso': 1.4, 'vat': 9, 'contractEnd': (TODAY + D(days=200)).isoformat()}
etot = round((.6 * 61 + (210 * .36 + 90 * .2 + 50 * .42) * .85 + 2.8) * 1.09, 2)
EB = [ebill(e0, e1, etot), ebill(e1, e2, etot)]
eh = [paid(b + D(days=10), etot, '') for b in (e1, e2)]; out += [(dt.date.fromisoformat(x['date']), 'bills', etot) for x in eh if dt.date.fromisoformat(x['date']) >= START]
bill('electricity', name='Electricity (Energia)', amount=150, freq='bimonthly', anchor=(e2 + D(days=71)).isoformat(), account='bills', cat='Utilities', variable=True, history=eh)
reads, d = [], e2 + D(days=3)
while d < TODAY:
    reads.append({'upTo': d.isoformat(), 'kwh': round(5.7 * d.day, 1), 'at': Z(d + D(days=1), 9)}); d += D(days=7)
# one loan, from the Bills Pocket
lf = month(START.replace(day=15), -6); n = 24
S['loans']['sofa'] = {'what': 'Sofa', 'lender': 'Shop finance', 'who': 'both', 'n': n, 'every': 'month', 'first': lf.isoformat(), 'start': lf.isoformat(), 'financed': 480, 'instalment': 20, 'lastAmount': 0, 'paidFrom': 'bills', 'charge': 'any', 'note': '', 'at': Z(START)}
out += [(month(lf, k), 'bills', 20) for k in range(n) if START <= month(lf, k) < TODAY]

# ---- the weeks: pays on Thursday and Friday, the transfers on Friday, a money check on Sunday evening ----
PLAN = {'rory': 420, 'thiago': 230, 'bills': 260, 'vaults': 25, 'ef': 30, 'card': 80}
SHOP = [(1, 'Corner shop', 'Groceries', 14), (3, 'Tobacco', 'Cigarettes', 30), (5, 'Big shop', 'Groceries', 92), (5, 'Wine', 'Drinks', 24)]
bal = {'joint': 60.0, 'bills': 900.0, 'vaults': 0.0, 'ef': 300.0, 'card': 1500.0}
S['config']['settings'] = {'incomeThiago': 250, 'keepThiago': 20, 'typeThiago': 'welfare', 'freqThiago': 'weekly', 'paydayThiago': 5, 'incomeRory': 480, 'keepRory': 60, 'typeRory': 'salary', 'freqRory': 'weekly', 'paydayRory': 4,
    'transferBills': PLAN['bills'], 'cardWeekly': PLAN['card'], 'cardLimit': 3000, 'cardApr': 14, 'cardStatementDay': 4, 'cardDueDay': 29, 'weekStart': 1, 'startedOn': START.isoformat(), 'vaultMode': 'one', 'holdBills': False, 'reasons': [], 'lastBackup': TODAY.isoformat(), 'lastBackupAt': Z(TODAY, 1), 'updatedAt': Z(START)}
S['config']['plan'] = {'efWeekly': PLAN['ef'], 'efBalance': 300, 'efOn': START.isoformat(), 'efAt': Z(START, 0), 'efAer': 0, 'efWhere': 'Savings', 'efStarter': 1000, 'ruleEf': START.isoformat(), 'roryPay': 'own', 'updatedAt': Z(START)}
def check(d, h, i):
    S['checks'][i] = {'date': d.isoformat(), 'at': Z(d, h), 'aib': 0, 'vaultPrev': {}, 'cardApp': round(bal['card'], 2), 'cardPend': 0, 'cardUnposted': 0, **{k: round(v, 2) for k, v in bal.items()}}
    S['cardlog']['b' + i] = {'type': 'balance', 'date': d.isoformat(), 'at': Z(d, h), 'amount': round(bal['card'], 2), 'note': 'From the money check'}
check(START, 0, 'c0')
day, share = START, {}
while day <= TODAY:
    w = mon(day); wk = w.isoformat(); past = day < TODAY
    W = S['weeks'].setdefault(wk, {'transfers': {}, 'transfersAt': {}, 'amounts': {}, 'updatedAt': Z(day)})
    if past:
        for d, acc, amt in out:
            if d == day: bal['bills' if acc == 'bills' else acc] -= amt
        def tick(k, a=None):
            W['transfers'][k] = True; W['transfersAt'][k] = Z(day, 14)
            if a: W['amounts'][k] = {'a': a, 'p': a, 'n': k}
        if day.weekday() == 3: tick('rory', PLAN['rory']); bal['joint'] += PLAN['rory']
        if day.weekday() == 4:
            tick('thiago', PLAN['thiago']); bal['joint'] += PLAN['thiago']
            for k in ('bills', 'vaults', 'ef'): tick(k, PLAN[k]); bal['joint'] -= PLAN[k]; bal[k] += PLAN[k]
            W['vaultSplit'] = {'psychologist': 13, 'tax': 8, 'locks': 2, 'cardfee': 2}
            tick('aib'); tick('card'); bal['joint'] -= PLAN['card']; bal['card'] -= PLAN['card']
            S['cardlog']['p' + wk] = {'type': 'payment', 'weekly': wk, 'date': day.isoformat(), 'at': Z(day, 14), 'amount': PLAN['card'], 'note': 'Weekly card payment'}
        for x, (wd, nm, cat, a) in enumerate(SHOP):
            if wd == day.weekday():
                a = round(a + ((w - START).days // 7 % 3) * 1.5, 2); bal['joint'] -= a
                S['spending'][f's{wk}{x}'] = {'date': day.isoformat(), 'at': Z(day, 16), 'what': nm, 'amount': a, 'cat': cat, 'who': 'thiago' if cat == 'Cigarettes' else 'both', 'kind': 'planned' if cat == 'Drinks' else 'need', 'paidFrom': 'joint', 'told': 'before', 'note': ''}
        if day.day == 4:
            S['cardlog']['s' + wk] = {'type': 'interest', 'stmt': day.isoformat(), 'date': (day + D(days=1)).isoformat(), 'amount': 14.2, 'base': round(bal['card'], 2), 'days': 30, 'at': Z(day + D(days=1), 9)}
        if day.day == 5 and any(v.get('type') == 'interest' and v['date'] == day.isoformat() for v in S['cardlog'].values()): bal['card'] += 14.2
        if day.weekday() == 6: check(day, 20, 'c' + wk); W['sent'] = Z(day, 21); hist('h' + wk, day, 'plan', 'Report sent to Rory')
    day += D(days=1)
for i, b in S['bills'].items():
    if b.get('vault'):
        b['saved'] = round(sum(w.get('vaultSplit', {}).get(i, 0) for w in S['weeks'].values()), 2); b['savedOn'] = max(c['date'] for c in S['checks'].values()); b['savedAt'] = max(c['at'] for c in S['checks'].values())
for i, (d, what, a, kind, told) in enumerate([(9, 'Lamp', 19, 'want', 'before'), (20, 'Plants', 12, 'impulse', 'after'), (33, 'Shoes', 45, 'need', 'before')]):   # on the card, before the last check counted them
    x = TODAY - D(days=d); S['spending'][f'card{i}'] = {'date': x.isoformat(), 'at': Z(x, 15), 'what': what, 'amount': a, 'cat': 'Home', 'who': 'both', 'kind': kind, 'paidFrom': 'card', 'told': told, 'note': ''}
    for k, v in S['checks'].items():
        if v['at'] >= Z(x, 15): v['card'] = round(v['card'] + a, 2); v['cardApp'] = v['card']; S['cardlog']['b' + k]['amount'] = v['card']
S['config']['energy'] = {'billId': 'electricity', 'mode': 'pocket', 'tariff': TARIFF, 'bills': EB, 'readings': reads, 'updatedAt': Z(TODAY, 0)}

# ---- what Claude and the database keep, and the emergency kit ----
last = TODAY - D(days=(TODAY.weekday() + 1) % 7 or 7)
S['config']['facts'] = {'checkedOn': last.isoformat(), 'checkedAt': Z(last, 22)}
S['config']['advice'] = {'date': last.isoformat(), 'at': Z(last, 22), 'headline': 'An invented quiet week.', 'focus': 'Keep going.', 'points': [{'st': 'ok', 't': 'Every transfer went out.'}]}
S['config']['health'] = {'at': Z(START), 'status': 'ok', 'summary': 'Invented.', 'tests': '1 of 1 checks passed', 'checks': [], 'fixes': [], 'suggestions': []}
S['config']['weather'] = {'at': Z(TODAY, 0), 'alerts': []}
S['config']['watch'] = {'at': Z(TODAY, 0), 'items': []}
S['config']['prep'] = {'county': 'Wexford', 'people': 2, 'cash': {'target': 200, 'step': 50, 'every': 4, 'from': 'ef', 'first': START.isoformat(), 'keep': 250}, 'starlink': {'kit': 199, 'standby': 10, 'roam': 45, 'wh': 1024, 'wAvg': 32, 'hours': 4},
    'agreed': {'rory': 'yes', 'on': START.isoformat(), 'said': 'Fine by me'}, 'plan': {}, 'summary': 'Nothing to act on.', 'checkedAt': Z(last, 22), 'checkedBy': 'Claude (weekly)',
    'alerts': [{'id': 'a1', 'date': last.isoformat(), 'level': 'info', 't': 'An invented update', 'what': 'Background.', 'url': 'https://www.gov.ie/en/test'}], 'why': [{'date': last.isoformat(), 't': 'An invented reason', 'what': 'Background.', 'url': 'https://www.gov.ie/en/test'}]}
for o, (i, st, cat, nm, q, cost, life) in enumerate([('p1booklet', 1, 'docs', 'Fill in the booklet', 1, 0, 0), ('p1plan', 1, 'docs', 'Our household plan', 1, 0, 0), ('p1meds', 1, 'meds', 'List the medicines', 1, 0, 0),
        ('p2water', 2, 'water', 'Bottled water, 5 L', 4, 6, 12), ('p2milk', 2, 'food', 'UHT milk', 3, 4, 4), ('p2radio', 2, 'comms', 'Battery radio', 1, 30, 0), ('p2first', 2, 'meds', 'First aid kit', 1, 20, 36),
        ('p3tins', 3, 'food', 'Tins', 16, 24, 18), ('p4mini', 4, 'comms', 'Starlink Mini', 1, 199, 0), ('p4station', 4, 'power', 'Power station', 1, 699, 0)]):
    S['prep'][i] = {'stage': st, 'cat': cat, 'name': nm, 'qty': q, 'unit': '', 'cost': cost, 'have': 0, 'how': '', 'note': '', 'order': o, 'status': 'active', **({'life': life} if life else {}), **({'auto': 'plan'} if i == 'p1plan' else {}), **({'key': i[2:]} if st == 4 else {})}
for k in range(6): hist(f'sys{k}', TODAY - D(days=3 * k + 1), 'system', f'System update: invented change {k + 1}.')
hist('old', START, 'plan', 'The invented household starts.'); hist('dec', TODAY - D(days=50), 'decision', 'An invented decision, together.', rory='yes', short='Decided together', tell='decided')

S['config']['brazil'] = {'agreed': {'on': START.isoformat(), 'said': 'Fine by me'}, 'rate': {'v': 6, 'on': START.isoformat(), 'fix': 1, 'pct': 1}, 'kept': {}}
for i, nm, y, was, price, plan in [('bra', 'Corner shop', 2012, 90, 12, True), ('brb', 'Old phone', 2013, 400, 40, True), ('brc', 'Store card', 2014, 5000, 600, True), ('brd', 'The big one', 2015, 90000, 20000, False)]:
    S['brazil'][i] = {'name': nm, 'owner': 'A fund', 'product': 'store credit', 'from': f'{y}-05-06', 'was': was, 'price': price, 'priceOn': TODAY.isoformat(), 'plan': plan, 'checks': {}, 'at': Z(START), **({} if plan else {'note': 'Invented: apart from the plan.'})}

shutil.rmtree(A.out, ignore_errors=True)
for coll, docs in S.items():
    os.makedirs(os.path.join(A.out, coll), exist_ok=True)
    for i, x in docs.items(): json.dump(x, open(os.path.join(A.out, coll, i + '.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print(f"{sum(len(x) for x in S.values())} invented documents in {A.out}, {START} to {TODAY}; today: {({k: round(v, 2) for k, v in bal.items()})}")
