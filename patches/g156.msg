Phone app g94: History and Show's estimate leave spike-flagged slabs out; Your Buys keeps them (g156)

Brett, after the tests of card-data research E204: "I like all your suggestions, but as for the spike rules, or as for
spike flag slabs, I would like to leave them in buys. When I click on the listing, I'll be able to see that it was
flagged anyways. But yes, I'm okay with the other things. Please do that and then update the history notes accordingly.
Also, please update the history page in the details section."

- History (hmdRows): a slab that carried an amber or red Spike Check on the 15th of the month it is bought in is left
  out (the replay file's new field 29, from the site build's spike_past.py). A month opened lists "No Spike Light"
  among the reasons; the top note says so. A replay file without lights: as before.
- Show (slabsStats): the Chance, Predicted Net Profit and Range do not count a lit slab, bought or in the buys, and take
  a slab still to find from the slabs without a light (kindCount(true)); one line says how many are not counted.
  Bought, In Your Buys, Still to Find and the money: as before. The cycle ROI (Details > Investment) follows.
- Your Buys, the Kinds pop-up, the records, the Price Check: unchanged.
- A lit slab's page: "Show's Estimate and History · Not Counted".
- Details > Model Performance: the step, a Flagged Slabs box with the measured shares, every figure measured again
  under the new rule; Price Spikes: Buys, Estimate and History; The 13 Kinds: what Beyond History costs, measured again.
- sw.js: ssc-v115.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
