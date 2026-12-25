const { IOSConfig } = require('@expo/config-plugins');

const IOS_DEPLOYMENT_TARGET = '16.4';

module.exports = function withIosDeploymentTarget(config) {
  const nextConfig = {
    ...config,
    ios: {
      ...config.ios,
      deploymentTarget: config.ios?.deploymentTarget ?? IOS_DEPLOYMENT_TARGET,
    },
  };
  return IOSConfig.DeploymentTarget.withDeploymentTarget(
    IOSConfig.DeploymentTarget.withDeploymentTargetPodfileProps(nextConfig),
  );
};
