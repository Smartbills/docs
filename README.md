<p align="center">
  <a href="https://smartbills.io/?utm_source=github&utm_medium=logo" target="_blank">
    <img src="https://cdn.smartbills.io/public/assets/logos/logo_black_transparent.svg" alt="smartbills" width="280" height="84">
  </a>
</p>

Smartbills is on a mission to help developers build the best financial tools. If you want to join us
[<kbd>**Check out our open positions**</kbd>](https://smartbills.io/careers/)

# Official Smartbills API documentation

Welcome to the official Smartbills API documentation. Here you will find comprehensive guides and documentation to help you start working with Smartbills as quickly as possible, as well as support if you get stuck. 

## Two sites

This repository builds two Mintlify sites:

| Site | Folder | Content |
| --- | --- | --- |
| [docs.smartbills.io](https://docs.smartbills.io/) | the repository root (`docs.json`) | Guides, SDKs, integrations and the help center |
| [developers.smartbills.io/docs](https://developers.smartbills.io/docs) | `developers/` (`developers/docs.json`) | The receipt network: guides, API reference and testing |

`.mintignore` keeps `developers/` out of the root site. Run `mint dev` from the folder of the site you're editing.

The Enrichment API reference, code tables and snippets are generated from its OpenAPI spec: `yarn enrichment:sync <path/to/receipt-network.yaml>` copies the spec into `developers/enrichment/openapi.yaml`, regenerates them and checks the result.

The SDK samples on the reference pages come from `samples/enrichment`: one program per SDK, with each operation's code between `[start operationId]` and `[end operationId]`. Compile them against the SDKs after changing them, then run `yarn enrichment:check`.

## Contribute
Please help us maintaing a high quality API documentation by contributing to the repository.

## Links

- [![Documentation](https://img.shields.io/badge/documentation-smartbills.io-green.svg)](https://docs.smartbills.io/)
- [![Stack Overflow](https://img.shields.io/badge/stack%20overflow-smartbills-green.svg)](http://stackoverflow.com/questions/tagged/smartbills)
- [![Twitter Follow](https://img.shields.io/twitter/follow/SmartbillsApp?label=SmartbillsApp&style=social)](https://twitter.com/intent/follow?screen_name=SmartbillsApp)

