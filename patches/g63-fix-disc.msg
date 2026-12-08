Graded Forecast: fix the % under being dropped (g62 commented it out)

The No hold change ended the hold's line in fcgInputs() with a comment, and
the % under was on the same line, so it was commented out: every graded
slab showed no chance and the summary said "NaN% under".

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
