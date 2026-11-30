import { paintResume } from "./resume-view";

// Published /resume only. The sheet is already in the document because this
// script sits at the end of the body.
void paintResume(document.body);
