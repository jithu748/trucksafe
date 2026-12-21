import TripForm from './components/form/TripForm.jsx';
import RouteMap from './components/map/RouteMap.jsx';
import RouteResults from './components/results/RouteResults.jsx';
import { useTripPlanner } from './hooks/useTripPlanner.js';

export default function App() {
  const planner = useTripPlanner();

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-screen-2xl items-center px-5 py-4">
          <div>
            <p className="text-lg font-semibold tracking-tight">TruckSafe</p>
            <p className="text-sm text-slate-300">Weather-aware truck routing</p>
          </div>
        </div>
      </header>
      <div className="mx-auto grid min-w-0 max-w-screen-2xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(22rem,28rem)_1fr] lg:px-8">
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="planner-title">
          <h1 id="planner-title" className="text-xl font-semibold tracking-tight">Trip planner</h1>
          <p className="mb-5 mt-1 text-sm text-slate-600">Choose or search for both locations, then enter departure time and load.</p>
          <TripForm
            onSubmit={planner.submit}
            busy={planner.busy}
            onCancel={planner.cancel}
            serverErrors={planner.serverErrors}
          />
          <div className="mt-6">
            <RouteResults
              state={planner.state}
              onRetryRoutes={planner.retryRoutes}
              onRetryAnalysis={planner.retryAnalysis}
              onSelectRoute={planner.selectRoute}
              onSelectCheckpoint={planner.selectCheckpoint}
              onSetOffsetHours={planner.setOffsetHours}
            />
          </div>
        </section>
        <RouteMap
          state={planner.state}
          onSelectRoute={planner.selectRoute}
          onSelectCheckpoint={planner.selectCheckpoint}
          onRetryRoutes={planner.retryRoutes}
          onRetryAnalysis={planner.retryAnalysis}
        />
      </div>
    </main>
  );
}
