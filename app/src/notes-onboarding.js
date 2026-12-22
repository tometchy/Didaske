// Keep first connection, repository identity and user-facing labels independent of DOM.
export async function connectPrivateNotes(invoke, user, binding) {
  const accountId = Number(user?.id);
  if (!Number.isSafeInteger(accountId) || accountId <= 0 ||
      (binding && binding.accountId !== accountId)) throw new Error("ACCOUNT_CHANGED");
  if (binding && (!Number.isSafeInteger(binding.repositoryId) || binding.repositoryId <= 0 || !binding.branch)) throw new Error("REPOSITORY_CHANGED");
  const repositoryId = binding?.repositoryId ?? null;
  const repo = await invoke("github_notes", {accountId, repositoryId, create: repositoryId === null});
  const id = Number(repo?.id);
  if (!Number.isSafeInteger(id) || id <= 0 || Number(repo.ownerId) !== accountId ||
      repo.name !== "Notes" || (repositoryId !== null && repositoryId !== id) ||
      typeof repo.defaultBranch !== "string" || !repo.defaultBranch ||
      (binding && binding.branch !== repo.defaultBranch)) throw new Error("REPOSITORY_CHANGED");
  return {accountId, repositoryId:id, branch:repo.defaultBranch};
}

export function needsInstallation(error) {
  const code = String(error?.message ?? error);
  return ["INSTALLATION_ACCESS_REQUIRED", "HTTP_403", "HTTP_404"].includes(code);
}

export function noteTitle(markdown, fallback) {
  const first = String(markdown ?? "").split(/\r?\n/).map(s => s.trim()).find(Boolean);
  return first?.replace(/^#{1,6}\s+/, "").trim().slice(0,100) || fallback;
}
