import { Navigate, Route, Routes } from 'react-router-dom';
import SiteLayout from './components/site/SiteLayout';
import { FULL_SITE } from './config';
import AdminLayout from './pages/admin/AdminLayout';
import Chapters from './pages/admin/Chapters';
import CheckIn from './pages/admin/CheckIn';
import Dashboard from './pages/admin/Dashboard';
import InvitationDetail from './pages/admin/InvitationDetail';
import Invitations from './pages/admin/Invitations';
import ReservationDetail from './pages/admin/ReservationDetail';
import Reservations from './pages/admin/Reservations';
import TravelBoard from './pages/admin/Travel';
import Invite from './pages/Invite';
import Board from './pages/site/Board';
import CheckinDisplay from './pages/admin/CheckinDisplay';
import Contact from './pages/site/Contact';
import EventDetails from './pages/site/EventDetails';
import ExploreDavao from './pages/site/ExploreDavao';
import Home from './pages/site/Home';
import InductionProjects from './pages/site/InductionProjects';
import Program from './pages/site/Program';
import Quill from './pages/site/Quill';
import MyRsvp from './pages/site/MyRsvp';
import Rsvp from './pages/site/Rsvp';

export default function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        {FULL_SITE ? (
          <>
            <Route path="/" element={<Home />} />
            <Route path="/event" element={<EventDetails />} />
            <Route path="/program" element={<Program />} />
            <Route path="/board" element={<Board />} />
            <Route path="/induction-projects" element={<InductionProjects />} />
            <Route path="/quill" element={<Quill />} />
            <Route path="/explore-davao" element={<ExploreDavao />} />
            <Route path="/rsvp" element={<Rsvp />} />
          </>
        ) : (
          // RSVP mode: the RSVP form is the whole public site. Other pages are hidden until launch.
          <>
            <Route path="/" element={<Rsvp />} />
            <Route path="/rsvp" element={<Navigate to="/" replace />} />
          </>
        )}
        <Route path="/invite" element={<Invite />} />
        <Route path="/i/:shortCode" element={<Invite />} />
        <Route path="/my-rsvp" element={<MyRsvp />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      <Route path="/admin/checkin-display" element={<CheckinDisplay />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="reservations" element={<Reservations />} />
        <Route path="reservations/:id" element={<ReservationDetail />} />
        <Route path="invitations" element={<Invitations />} />
        <Route path="invitations/:id" element={<InvitationDetail />} />
        <Route path="chapters" element={<Chapters />} />
        <Route path="travel" element={<TravelBoard />} />
        <Route path="checkin" element={<CheckIn />} />
      </Route>
    </Routes>
  );
}
