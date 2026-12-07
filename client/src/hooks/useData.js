import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/common/States.jsx';

export const useData = (key, read, options) => useQuery({
  queryKey: key, queryFn: ({ signal }) => read(signal), ...options
});

export function useTransportMutation(write, prefixes, message = 'Saved.', afterSave) {
  const cache = useQueryClient();
  const notify = useToast();
  return useMutation({
    mutationFn: write,
    onSuccess: (result) => {
      afterSave?.(result);
      if (message) notify(message);
      return Promise.all(prefixes.map((prefix) => cache.invalidateQueries({ queryKey: [prefix] })));
    }
  });
}
