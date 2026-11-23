# Design

## Data Model

### Entity

| Fieldname | Key | Type | Description |
|-----------|-----|------|-------------|
| ID | X | String | ID might be an UUID
| Name | | String | 
| Description | | String |
| Image | | URL
| Cluster | | String | ID of the cluster

Each entity belongs to a cluster. The cluter itself has an entry in this table and an entry in the cluster table to define the color. The UUIDs are equal.

### Relationship

| Fieldname | Key | Type | Description |
|-----------|-----|------|-------------|
| From | X | UUID | Form Entiy |
| To | X | UUID | To Entity
| Type | X | RelationshipType | Type of Relationship
| Unidirectional | | Boolean | Unidirectional or Bidirectional 

### Cluster

| Fieldname | Key | Type | Description |
|-----------|-----|------|-------------|
| ID | X | UUID | ID of Cluster |
| ColorR | | Int | RGB-Color - Red 
| ColorG | | Int | RGB-Color - Green 
| ColorB | | Int | RGB-Color - Blue 

### RelationshipType

| Fieldname | Key | Type | Description |
|-----------|-----|------|-------------|
| Type | X | RelationshipType | Type |
| ColorR | | Int | RGB-Color - Red 
| ColorG | | Int | RGB-Color - Green 
| ColorB | | Int | RGB-Color - Blue 

## Persistency

### Structured Data

In a first version the data is persisted as one JSON file per table. Folder data.

### Images

In a first version the images are persisted as single files in folder data/images. This folder must be served statically to the UI later on.

## Server

The server should be implemented to support the React UI. It currently must expose the structured data and the images. 

## UI

We use React as the UI framework. In a first version we only support displaying the data.

### Cards

In the canvas we draw one card per entity. This card displays:

- the name of the entity in the header area
- the image of the entity in the upper part of the body
- the description of the entity in the lower part of the body

The header and the boundary of the body is displayed in the color of the corresponding cluster.

The cards have a default overall size height 400 pixels and  width 300 pixels.

### Relations

Every relationship connects two entities. From a displaying perspective we:

- draw the realationship as a line from the center to the center of the corresponding cards. This line is behind the card, i.e does not hide the card. 
- If the relationship is unidirectional, then there should be a small arrow where the line touches the target card.
- Every relationship is displayed in a color defined per relationship type.

### UI Interaction

It should be possible to drag each card by pressing the left mouse button anywhere on the card and moving the mouse. The card stays where the mounse button in released. The lines of the relationships should be updated - either while moving the card or when releasing the button.

For a first prototype the cards should be displayed in an arbitrary order such that the complete card is visible.