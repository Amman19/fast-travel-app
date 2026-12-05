// Routes follow the Phase 3 sitemap. Screen IDs are in the comments.
import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { currentUser, getState, setState, useStore } from './store.js';
import { Onboarding, PermissionDenied, SessionExpired, Splash } from './screens/AppStates.jsx';
import { Announcements, Home } from './screens/Home.jsx';
import { SearchBus, SearchResults, SuggestedStops } from './screens/Search.jsx';
import { BusDetails, ReportProblem, RouteMap, StopList } from './screens/Bus.jsx';
import { AdminAnnouncements, EditRoute, ManageRoutes, ProblemReports } from './screens/Manage.jsx';
import Chat from './screens/Chat.jsx';
import { CreateAccount, Language, Notifications, Profile, Settings, SignIn } from './screens/Account.jsx';
import { BuyTicket, MyTickets, Payment, PaymentResult, Shuttle, ShuttleDone, TicketDetails } from './screens/Tickets.jsx';
import { AdminRequest, AdminRequests } from './screens/Admin.jsx';

const SESSION_MINUTES = 30;

// Screens that need to know who the student is. A signed-out student goes to
// Sign In; a student whose session timed out sees the Session expired state.
function RequireAuth({ role, hostel, children }) {
  const loc = useLocation();
  const s = useStore();
  const user = currentUser();
  if (!user) {
    const to = s.sessionExpired ? '/session-expired' : '/signin';
    return <Navigate to={to} replace state={{ from: loc.pathname + loc.search }} />;
  }
  if (role && user.role !== role) return <Navigate to="/profile" replace />;
  if (hostel && !user.hostel) return <Navigate to="/home" replace />;
  return children;
}

function useSessionTimeout() {
  const loc = useLocation();
  useEffect(() => {
    const { session } = getState();
    if (!session) return;
    if (Date.now() - session.at > SESSION_MINUTES * 60 * 1000) setState({ session: null, sessionExpired: true });
    else setState({ session: { ...session, at: Date.now() } });
  }, [loc.pathname]);
}

export default function App() {
  const nav = useNavigate();
  const loc = useLocation();
  const lang = useStore((s) => s.lang);
  const [booted, setBooted] = useState(false);
  useSessionTimeout();

  // Android-style: the browser's offline/online events update the screen at once.
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    window.addEventListener('online', f);
    window.addEventListener('offline', f);
    return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
  }, []);

  if (!booted) {
    return (
      <div className="phone">
        <Splash onDone={() => {
          setBooted(true);
          if (!getState().onboarded) nav('/welcome', { replace: true });
          else if (loc.pathname === '/') nav('/home', { replace: true });
        }} />
      </div>
    );
  }

  const ticketGuard = (el) => <RequireAuth hostel>{el}</RequireAuth>;
  return (
    <div className="phone" dir={lang === 'ur' ? 'rtl' : 'ltr'} lang={lang}>
      <Routes>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/welcome" element={<Onboarding />} />{/* AW-01 */}
        <Route path="/home" element={<Home />} />{/* S-02 */}
        <Route path="/search" element={<SearchBus />} />{/* S-03 */}
        <Route path="/results" element={<SearchResults />} />{/* S-04 */}
        <Route path="/bus/:number" element={<BusDetails />} />{/* S-05 */}
        <Route path="/bus/:number/map" element={<RouteMap />} />{/* S-06 */}
        <Route path="/bus/:number/stops" element={<StopList />} />{/* S-07 */}
        <Route path="/bus/:number/report" element={<ReportProblem />} />{/* S-23 */}
        <Route path="/chat" element={<Chat />} />{/* S-08 */}
        <Route path="/suggested" element={<SuggestedStops />} />{/* S-09 */}
        <Route path="/announcements" element={<Announcements />} />{/* S-10 */}
        <Route path="/profile" element={<Profile />} />{/* S-11 */}
        <Route path="/settings" element={<Settings />} />
        <Route path="/language" element={<Language />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/notifications/denied" element={<PermissionDenied />} />{/* AW-05 */}
        <Route path="/shuttle" element={<RequireAuth><Shuttle /></RequireAuth>} />{/* S-12 */}
        <Route path="/shuttle/done" element={<RequireAuth><ShuttleDone /></RequireAuth>} />{/* S-13 */}
        <Route path="/ticket" element={ticketGuard(<BuyTicket />)} />{/* S-14 */}
        <Route path="/payment" element={ticketGuard(<Payment />)} />{/* S-15 */}
        <Route path="/payment-result" element={ticketGuard(<PaymentResult />)} />{/* S-16 */}
        <Route path="/tickets" element={ticketGuard(<MyTickets />)} />{/* S-17 */}
        <Route path="/tickets/:id" element={ticketGuard(<TicketDetails />)} />{/* S-18 */}
        <Route path="/admin" element={<RequireAuth role="admin"><AdminRequests /></RequireAuth>} />{/* S-19 */}
        <Route path="/admin/routes" element={<RequireAuth role="admin"><ManageRoutes /></RequireAuth>} />{/* S-24 */}
        <Route path="/admin/routes/new" element={<RequireAuth role="admin"><EditRoute /></RequireAuth>} />{/* S-25 */}
        <Route path="/admin/routes/:number" element={<RequireAuth role="admin"><EditRoute /></RequireAuth>} />{/* S-25 */}
        <Route path="/admin/reports" element={<RequireAuth role="admin"><ProblemReports /></RequireAuth>} />{/* S-26 */}
        <Route path="/admin/announcements" element={<RequireAuth role="admin"><AdminAnnouncements /></RequireAuth>} />{/* S-27 */}
        <Route path="/admin/:id" element={<RequireAuth role="admin"><AdminRequest /></RequireAuth>} />{/* S-20 */}
        <Route path="/signin" element={<SignIn />} />{/* S-21 */}
        <Route path="/create-account" element={<CreateAccount />} />{/* S-22 */}
        <Route path="/session-expired" element={<SessionExpired />} />{/* AW-04 */}
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </div>
  );
}
