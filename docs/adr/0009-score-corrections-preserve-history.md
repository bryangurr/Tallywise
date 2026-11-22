# Score corrections preserve history

Confirmed score changes remain in a game's history. Edits and corrections add new uniquely identified changes that produce the revised total while retaining the earlier entry, including when an offline conflict is resolved in favor of the host. This keeps visible results explainable and supports safe replay of offline operations without duplicating them.

ADR-0011 defines a narrow exception: when the host explicitly deletes a Player from an ongoing Game, that Player's individual score entries are permanently removed from that Game. Score corrections continue to retain prior values.
