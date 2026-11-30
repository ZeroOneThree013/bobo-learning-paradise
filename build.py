#!/usr/bin/env python3
"""把 src/ content/ assets/ 打包成根目錄的單一 index.html。
用法：
  python3 build.py                     打包（含資料檢查）
  python3 build.py --check-pack <資料夾>  只檢查私人課程包（例如 ../nlp-course-pack），不打包"""
import base64, glob, json, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(ROOT, *a)
JS_FILES = ['core', 'pack', 'labs', 'viz', 'app', 'account']
THEME_KEYS = ('id', 'order', 'icon', 'title', 'sub', 'idBase', 'intro', 'channel', 'videos', 'official')
UNIT_KEYS = ('id', 'n', 'icon', 'title', 'sub', 'official', 'cards', 'questions', 'lab')


def read(path):
    with open(P(path), encoding='utf-8', newline='') as f:
        return f.read()


def b64(path):
    with open(P(path), 'rb') as f:
        return base64.b64encode(f.read()).decode('ascii')


def js(obj):
    return json.dumps(obj, ensure_ascii=False)


def load_themes(base=None):
    """讀取 <base>/content/<主題>/theme.json 與該主題的 u*.json，依 theme.json 的 order 排序。base 預設是本專案。"""
    base = base or ROOT
    load = lambda p: json.load(open(p, encoding='utf-8'))
    themes = []
    for tp in glob.glob(os.path.join(base, 'content', '*', 'theme.json')):
        d = os.path.basename(os.path.dirname(tp))
        theme = load(tp)
        theme['_dir'] = d
        units = [load(p) for p in glob.glob(os.path.join(base, 'content', d, 'u*.json'))]
        units.sort(key=lambda u: u.get('n', 0))
        theme['_units'] = units
        themes.append(theme)
    themes.sort(key=lambda t: t.get('order', 99))
    return themes


def validate(themes, pack=False):
    """檢查主題與單元資料格式。errors 會讓打包失敗，warnings 只提醒。
    pack=True 是私人課程包：影片與官方資料的網址可以省略。"""
    errors, warns = [], []
    labs = set(re.findall(r'^Labs\.(\w+) =', read('src/labs.js'), re.M))
    seen_ids = {}
    for t in themes:
        tw = '主題 %s' % t['_dir']
        miss = [k for k in THEME_KEYS if k not in t]
        if miss:
            errors.append('%s 的 theme.json 缺少欄位：%s' % (tw, ', '.join(miss))); continue
        if t['id'] != t['_dir']: errors.append('%s：theme.json 的 id 必須等於資料夾名稱' % tw)
        if not isinstance(t['idBase'], int) or t['idBase'] < 0 or t['idBase'] % 100: errors.append('%s：idBase 必須是 0、100、200… 的整數' % tw)
        if not t['videos']: errors.append('%s：videos 至少要有一支影片' % tw)
        for v in t['videos']:
            if not v.get('title'): errors.append('%s：每支影片需要 title' % tw)
            elif not pack and not str(v.get('url', '')).startswith('http'): errors.append('%s：每支影片需要 title 與 url' % tw)
        uids = {u.get('id') for u in t['_units']}; seen_c = {}
        for c in t.get('chapters', []):
            cw = '%s 的章 %s' % (tw, c.get('id', '?'))
            if not (isinstance(c.get('id'), str) and re.fullmatch(r'[\w-]+', c['id']) and (isinstance(c.get('no'), int) or (isinstance(c.get('no'), str) and re.fullmatch(r'[A-Za-z0-9]{1,6}', c['no']))) and c.get('title') and isinstance(c.get('units'), list) and c['units']): errors.append(cw + '：需要 id（英數字）、no（數字，或 HW3 這類 1–6 個英數字）、title、units'); continue
            for x in c['units']:
                if x not in uids: errors.append('%s：單元 %s 不存在' % (cw, x))
                if x in seen_c: errors.append('%s：單元 %s 已經在章 %s 裡' % (cw, x, seen_c[x]))
                seen_c[x] = c['id']
            ls = c.get('listen')
            if ls is not None:
                if not (isinstance(ls, dict) and isinstance(ls.get('prompt'), str) and ls['prompt'].strip() and isinstance(ls.get('sources'), list) and ls['sources']): errors.append(cw + '：listen 需要 sources（至少一項）與 prompt')
                elif 'audio' in ls and not re.fullmatch(r'[\w-]+', str(ls['audio'])): errors.append(cw + '：listen.audio 只能用英數字、底線、減號（對應 audio/<名稱>.m4a）')
        if 'labels' in t and not (isinstance(t['labels'], dict) and all(isinstance(v, (str, bool)) for v in t['labels'].values())): errors.append('%s：labels 必須是「名稱: 文字」的物件' % tw)
        if not t['_units']: errors.append('%s 沒有任何單元' % tw)
        for i, u in enumerate(t['_units'], 1):
            exp = 'u%d' % (t['idBase'] + i)
            w = u.get('id', '?')
            miss = [k for k in UNIT_KEYS if k not in u]
            if miss: errors.append('%s 缺少欄位：%s' % (w, ', '.join(miss))); continue
            if pack:   # 私人課程包可以跳號（照大綱先做重點單元），但 id 仍須等於 u + idBase + n
                if not (isinstance(u['n'], int) and 1 <= u['n'] <= 99 and u['id'] == 'u%d' % (t['idBase'] + u['n'])): errors.append('%s：n 必須是 1~99，且 id = u + idBase + n' % w)
                elif sum(1 for x in t['_units'] if x.get('n') == u['n']) > 1: errors.append('%s：n 重複' % w)
            elif u['n'] != i or u['id'] != exp: errors.append('%s：這個主題第 %d 個單元的 id 必須是 %s、n 必須是 %d（id = u + idBase + n）' % (w, i, exp, i))
            if u['id'] in seen_ids: errors.append('%s：id 與主題 %s 重複' % (w, seen_ids[u['id']]))
            seen_ids[u['id']] = t['_dir']
            if not re.fullmatch(r'u\d{1,3}', u['id']): errors.append('%s：id 必須是 u 加 1~3 位數字（後端同步只認這個格式）' % w)
            if 'video' in u and not (isinstance(u['video'], int) and 0 <= u['video'] < len(t['videos'])): errors.append('%s：video 必須是 theme.json 裡 videos 的索引' % w)
            if not u['cards']: errors.append('%s 沒有學習卡片' % w)
            for c in u['cards']:
                if 'fig' in c and not (isinstance(c['fig'], str) and c['fig'].lstrip().startswith('<svg') and '<script' not in c['fig'].lower()): errors.append('%s：卡片「%s」的 fig 必須是 <svg> 開頭的 SVG，且不能有 script' % (w, c.get('t', '')))
            for c in u['cards']:
                if not (isinstance(c.get('t'), str) and isinstance(c.get('body'), str)): errors.append('%s：卡片需要 t 與 body' % w)
            ch = []
            for j, q in enumerate(u['questions'], 1):
                ty, where = q.get('type'), '%s 第 %d 題' % (w, j)
                if ty not in ('choice', 'tf', 'fill'): errors.append(where + '：type 必須是 choice/tf/fill'); continue
                if not q.get('q') or not q.get('explain'): errors.append(where + '：需要 q 與 explain')
                if ty == 'choice':
                    o, a = q.get('options'), q.get('answer')
                    if not (isinstance(o, list) and 2 <= len(o) <= 4 and isinstance(a, int) and 0 <= a < len(o)): errors.append(where + '：options 需 2~4 項，answer 是 0 起算的索引')
                    else: ch.append(a)
                if ty == 'tf' and not isinstance(q.get('answer'), bool): errors.append(where + '：answer 必須是 true/false')
                if ty == 'fill':
                    if '___' not in q.get('code', ''): errors.append(where + '：code 必須含 ___')
                    if not (q.get('answers') and isinstance(q.get('hints'), list)): errors.append(where + '：需要 answers 與 hints')
                    if 'ci' in q and not isinstance(q['ci'], bool): errors.append(where + '：ci 必須是 true/false')
                if 'zh' in q:
                    z = q['zh']
                    if not (isinstance(z, dict) and isinstance(z.get('q'), str) and z['q']): errors.append(where + '：zh 必須是物件，且有中文的 q')
                    elif ty == 'choice' and 'options' in z and not (isinstance(z['options'], list) and len(z['options']) == len(q.get('options') or [])): errors.append(where + '：zh.options 的數量要和 options 一樣')
                    elif ty == 'fill' and 'code' in z and '___' not in z['code']: errors.append(where + '：zh.code 也必須含 ___')
            if len(ch) >= 2 and len(set(ch)) == 1: warns.append('%s：單選題答案位置全是 %s，請分散 A~D' % (w, 'ABCD'[ch[0]]))
            lab = u['lab']
            if lab.get('type') not in labs: errors.append('%s：lab.type「%s」在 src/labs.js 找不到（已有：%s）' % (w, lab.get('type'), ', '.join(sorted(labs))))
            if lab.get('type') == 'sort' and u['id'] != 'u1':
                if sorted(lab.get('lines', [])) != sorted(lab.get('answer', [None])): errors.append(w + '：sort 的 lines 與 answer 必須是同一組行')
                elif lab['lines'] == lab['answer']: errors.append(w + '：sort 的 lines 不能已經是正確順序')
                if not lab.get('hint'): warns.append(w + '：sort 建議加 hint')
                if 'ok' in lab and not isinstance(lab['ok'], str): errors.append(w + '：lab.ok 必須是字串')
    return errors, warns


def main():
    themes = load_themes()
    errors, warns = validate(themes)
    for m in warns: print('⚠ ' + m)
    if errors:
        for m in errors: print('✗ ' + m)
        raise SystemExit('資料檢查失敗，沒有產生 index.html')

    meta, units = [], []
    for t in themes:
        meta.append({k: v for k, v in t.items() if not k.startswith('_')})
        for u in t['_units']:
            units.append(dict(u, theme=t['id']))
    mascot = {os.path.splitext(os.path.basename(p))[0]: 'data:image/webp;base64,' + b64(os.path.relpath(p, ROOT))
              for p in sorted(glob.glob(P('assets', 'mascot', '*.webp')))}
    order = ['happy', 'cheer', 'sad', 'think']   # 維持固定的表情順序
    mascot = dict(sorted(mascot.items(), key=lambda kv: order.index(kv[0]) if kv[0] in order else 99))

    data = '\n'.join(['const THEMES = %s;' % js(meta), 'const UNITS = %s;' % js(units), 'const MASCOT = %s;' % js(mascot)])
    out = read('src/template.html')
    out = out.replace('{{CSS}}', read('src/style.css'))
    out = out.replace('{{CONFIG}}', read('src/config.js'))
    out = out.replace('{{DATA}}', data)
    out = out.replace('{{JS}}', '\n'.join(read('src/%s.js' % n) for n in JS_FILES))
    out = re.sub(r'\{\{b64:([^}]+)\}\}', lambda m: b64(m.group(1)), out)
    with open(P('index.html'), 'w', encoding='utf-8', newline='') as f:
        f.write(out)
    print('built index.html (%d bytes, %d themes, %d units)' % (len(out.encode('utf-8')), len(meta), len(units)))


def check_pack(base):
    """檢查私人課程包；同時確認它和本專案內建的書沒有 id、idBase 衝突。"""
    themes = load_themes(os.path.abspath(base))
    if not themes: raise SystemExit('✗ %s 裡找不到 content/<書>/theme.json' % base)
    errors, warns = validate(themes, pack=True)
    built = load_themes()
    bid = {t['id'] for t in built}; bbase = {t['idBase'] for t in built}
    for t in themes:
        if t['id'] in bid: errors.append('書 %s：id 和內建的書重複' % t['id'])
        if t.get('idBase') in bbase: errors.append('書 %s：idBase %s 已被內建的書使用' % (t['id'], t.get('idBase')))
    for m in warns: print('⚠ ' + m)
    for m in errors: print('✗ ' + m)
    if errors: raise SystemExit('課程包檢查失敗')
    n = sum(len(t['_units']) for t in themes)
    ch = sum(len(t.get('chapters', [])) for t in themes)
    fg = sum(1 for t in themes for u in t['_units'] for c in u['cards'] if 'fig' in c)
    cards = sum(len(u['cards']) for t in themes for u in t['_units'])
    print('pack OK (%d themes, %d chapters, %d units, figures %d / %d cards)' % (len(themes), ch, n, fg, cards))


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--check-pack': check_pack(sys.argv[2])
    else: main()
