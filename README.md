# Keka Biometric Average

A lightweight Chrome extension that calculates your **Average Gross Hours Per Day In Office** on Keka using only your biometric logs, applying Keka's half-day and monthly truncation rules, and showing how many hours you need per remaining working day to hit a 9-hour average.

## Features
- **Biometric-Only Filtering:** Automatically excludes weekends, holidays, full-day WFH, and full-day leaves.
- **Half-Day Support:** Detects half-day WFH and half-day Leave entries and applies Keka's 9-hour baseline conversion (`9h + (biometric_mins - 4h 30m) / 2`).
- **Monthly Truncation:** Matches Keka's reporting by truncating leftover monthly minutes before dividing by counted days.
- **Current Month Target:** Excludes today's in-progress hours, auto-detects remaining working days (excluding weekends & holidays), and lets you manually adjust days left to see the exact hours needed per day.
- **Privacy First:** Runs entirely in your browser using your active Keka session. No data is sent to any external server.

## Installation
1. Clone this repository or click **Code → Download ZIP** and extract it:

       git clone https://github.com/adnanalameer16/keka-avg.git

2. Open Chrome (or Brave/Edge) and go to `chrome://extensions/`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the cloned/extracted `keka-avg` folder.
5. Pin **Keka Biometric Average** to your extensions bar for quick access.

## Usage
1. Log in to your Keka portal (`https://<your-org>.keka.com`).
2. Click the **Keka Biometric Average** extension icon.
3. Select the month (defaults to the current month) and click **Calculate**.
4. *(Optional)* Adjust the **Working days left** input if you plan to take WFH or leave on upcoming days—the required hours per day will update live.

## Updating
If you cloned the repo, pull the latest changes and click the **Reload (↻)** button on the extension card at `chrome://extensions/`:

    git pull
