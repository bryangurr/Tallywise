export const gameHeaderLayout = {
  container: {
    width: '100%' as const,
    height: 40,
    position: 'relative' as const,
  },
  back: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    height: 40,
    justifyContent: 'center' as const,
  },
  actions: {
    position: 'absolute' as const,
    top: 0,
    right: 0,
    height: 40,
    flexDirection: 'row' as const,
    flexWrap: 'nowrap' as const,
    alignItems: 'center' as const,
    gap: 18,
    flexShrink: 0,
  },
};
