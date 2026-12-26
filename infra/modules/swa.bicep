@description('Azure region for SWA. Must be one of: centralus, eastus2, eastasia, westeurope, westus2.')
param location string

@description('Resource name prefix (e.g. pk-prd-www).')
param prefix string

@description('SWA SKU.')
@allowed([
  'Free'
  'Standard'
])
param sku string = 'Free'

resource swa 'Microsoft.Web/staticSites@2023-12-01' = {
  name: '${prefix}-swa-ae'
  location: location
  sku: {
    name: sku
    tier: sku
  }
  properties: {
    provider: 'None'
    stagingEnvironmentPolicy: 'Enabled'
    allowConfigFileUpdates: true
    enterpriseGradeCdnStatus: 'Disabled'
  }
}

// Bicep owns ALL app settings on this SWA. Any setting not listed here is removed on deploy, so add new
// settings here rather than out-of-band in the portal. The site is static and needs none. Keep this
// resource even while the list is empty: without it a deploy leaves the settings already in Azure alone,
// and those of the old sign-up Function (a storage key among them) would stay.
resource swaSettings 'Microsoft.Web/staticSites/config@2023-12-01' = {
  parent: swa
  name: 'appsettings'
  properties: {}
}

output id string = swa.id
output name string = swa.name
output defaultHostname string = swa.properties.defaultHostname
