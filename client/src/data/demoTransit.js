export const demoStops = [
  { id: 'fort', name: 'Fort Railway Station', shortName: 'Fort', area: 'Colombo 01' },
  { id: 'pettah', name: 'Pettah Bus Stand', shortName: 'Pettah', area: 'Colombo 11' },
  { id: 'nugegoda', name: 'Nugegoda Junction', shortName: 'Nugegoda', area: 'Colombo District' },
  { id: 'maharagama', name: 'Maharagama Town', shortName: 'Maharagama', area: 'Colombo District' },
];

export const demoBus = {
  id: 'nd-2398',
  busNumber: 'ND 2398',
  routeNumber: '138',
  routeLabel: 'Fort → Maharagama',
  operator: 'Example operator',
  status: 'active',
  crowd: 'moderate',
  eta: '6 min',
  nextStop: 'Fort Railway Station',
  sample: true,
};

export const demoJourney = {
  routeNumber: '138',
  title: 'Fort to Maharagama',
  road: 'High Level Road',
  durationMinutes: 42,
  stops: demoStops,
  fare: null,
  serviceType: 'Example route',
  sample: true,
};

export const demoArrivals = [
  { id: 'nd-2398', busNumber: 'ND 2398', routeNumber: '138', destination: 'Maharagama', eta: '6 min', crowd: 'Some seats' },
  { id: 'nb-7124', busNumber: 'NB 7124', routeNumber: '138', destination: 'Maharagama', eta: '14 min', crowd: 'Standing' },
];

export function findDemoStop(stopId) {
  return demoStops.find((stop) => stop.id === stopId) ?? null;
}

export function findDemoBus(busId) {
  const arrival = demoArrivals.find((bus) => bus.id === busId);
  if (!arrival) return null;
  return { ...demoBus, ...arrival, id: arrival.id, sample: true };
}
