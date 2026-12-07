import { EventWorkspace } from "../OrganizerWorkspace.jsx";
import OrganizerBoothList from "./OrganizerBoothList.jsx";

export default function OrganizerEventBoothManagement() {
  return (
    <EventWorkspace title="จัดการบูธ">
      {event => <OrganizerBoothList key={event.id} event={event} />}
    </EventWorkspace>
  );
}
