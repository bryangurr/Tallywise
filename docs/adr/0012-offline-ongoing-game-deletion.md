# Offline deletion of Ongoing games

When a Host deletes an Ongoing game while offline, hide the Game session from that Host's Ongoing Games list immediately and keep the deletion pending for sync. Transient failures keep it pending; restore the Game session with a clear error only if the server permanently rejects deletion. This preserves the Host's immediate intent without treating an unconfirmed shared-game deletion as complete for all participants.
