import { EventWorkspace } from "../OrganizerWorkspace.jsx";
import OrganizerBoothList from "./OrganizerBoothList.jsx";

export default function OrganizerEventMap() {
  return (
    <EventWorkspace title="แผนผังบูธ">
      {event => <OrganizerBoothList key={event.id} event={event} showMap />}
    </EventWorkspace>
  );
}
