# Score corrections preserve history

Confirmed score changes remain in a game's history. Edits and corrections add new uniquely identified changes that produce the revised total while retaining the earlier entry, including when an offline conflict is resolved in favor of the host. This keeps visible results explainable and supports safe replay of offline operations without duplicating them.

ADR-0011 defines a narrow exception: when the Host explicitly deletes a Player from an Ongoing game, that Player's individual Score changes are permanently removed from that game. ADR-0016 defines a separate exception for Host-confirmed Score deletion, which removes the selected Score change and its derived corrections. Other Score corrections continue to retain prior values.
