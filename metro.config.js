const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const frontendRoot = path.resolve(projectRoot, 'frontend');
const frontendNodeModules = path.resolve(frontendRoot, 'node_modules');
const rootNodeModules = path.resolve(projectRoot, 'node_modules');

const SINGLETON_PACKAGES = [
  'react',
  'react-dom',
  'react-native',
  'react-native-web',
  'react-native-safe-area-context',
  'zustand',
  'use-sync-external-store',
];

const config = getDefaultConfig(projectRoot);

// Ensure singleton dependencies resolve to frontend/node_modules so no duplicate react/react-native exists.
config.resolver.disableHierarchicalLookup = true;
config.resolver.nodeModulesPaths = [frontendNodeModules, rootNodeModules];

config.resolver.extraNodeModules = {
  react: path.resolve(frontendNodeModules, 'react'),
  'react-dom': path.resolve(frontendNodeModules, 'react-dom'),
  'react-native': path.resolve(frontendNodeModules, 'react-native'),
  'react-native-web': path.resolve(frontendNodeModules, 'react-native-web'),
  'react-native-safe-area-context': path.resolve(frontendNodeModules, 'react-native-safe-area-context'),
  zustand: path.resolve(frontendNodeModules, 'zustand'),
  'use-sync-external-store': path.resolve(frontendNodeModules, 'use-sync-external-store'),
};

const escapedRootNodeModules = rootNodeModules.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const singletonBlocks = SINGLETON_PACKAGES.map(
  (pkg) => new RegExp(`^${escapedRootNodeModules}[\\\\/]${pkg}[\\\\/].*`)
);
config.resolver.blockList = config.resolver.blockList
  ? Array.isArray(config.resolver.blockList)
    ? [...config.resolver.blockList, ...singletonBlocks]
    : [config.resolver.blockList, ...singletonBlocks]
  : singletonBlocks;

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const isSingleton = SINGLETON_PACKAGES.some(
    (pkg) => moduleName === pkg || moduleName.startsWith(`${pkg}/`)
  );
  const nextContext = isSingleton
    ? { ...context, originModulePath: path.join(frontendRoot, 'index.js') }
    : context;

  if (defaultResolveRequest) {
    return defaultResolveRequest(nextContext, moduleName, platform);
  }
  return nextContext.resolveRequest(nextContext, moduleName, platform);
};

module.exports = config;
