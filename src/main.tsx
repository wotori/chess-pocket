import { createRoot } from "react-dom/client";
import { App } from "./App";
import { account } from "./services/auth";
import { loadCatalog } from "./services/database";
const root = createRoot(document.getElementById("root")!);
Promise.all([loadCatalog(), account()])
  .then(([catalog, user]) => root.render(<App {...catalog} user={user} />))
  .catch((e) => {
    console.error(e);
    root.render(
      <p>
        Не удалось открыть базу партий. Обновите страницу в современном
        браузере.
      </p>,
    );
  });
