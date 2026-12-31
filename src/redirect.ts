import { movedPage } from "../shared/domains";

// Run before downloading the application and its SQLite catalogue.
const destination = movedPage(new URL(location.href));
if (destination) location.replace(destination);
