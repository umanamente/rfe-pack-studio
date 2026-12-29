/** Chrome without a window and without a video card. */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const executablePath = process.env.CHROME ?? ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
export const launch = () => chromium.launch({ headless: true, ...(executablePath ? { executablePath } : { channel: 'chrome' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
