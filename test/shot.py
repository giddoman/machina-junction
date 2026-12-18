import sys, asyncio
from playwright.async_api import async_playwright

async def main():
    out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/mj.png'
    script = sys.argv[2] if len(sys.argv) > 2 else ''
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
        pg = await b.new_page(viewport={'width': int(sys.argv[3]) if len(sys.argv)>3 else 1340, 'height': int(sys.argv[4]) if len(sys.argv)>4 else 820})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto('file:///home/claude/machina/test/preview.html')
        await pg.wait_for_timeout(600)
        if script:
            await pg.evaluate(script)
            await pg.wait_for_timeout(400)
        await pg.screenshot(path=out)
        print('errors:', errs)
        await b.close()

asyncio.run(main())
