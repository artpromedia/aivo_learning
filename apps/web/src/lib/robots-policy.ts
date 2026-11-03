export function metadataRobotsForDeployEnv(deployEnv: string | undefined) {
  const production = deployEnv === "production";
  return { index: production, follow: production };
}
