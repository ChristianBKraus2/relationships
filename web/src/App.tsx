import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GraphView } from './components/GraphView.js';

const queryClient = new QueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <GraphView />
    </QueryClientProvider>
  );
}
